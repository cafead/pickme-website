package expo.modules.pmkeepalive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

private const val PREFS = "pm_keep_alive"
private const val LINE = "keep-alive"
private const val LINE_ID = 7301
private const val EVERY_MS = 10_000L
private const val AGAIN_MS = 60_000L

object KeepAlive {
  fun prefs(c: Context): SharedPreferences = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun save(c: Context, on: Boolean, base: String?, auth: String?, push: String?, channel: String?) {
    val e = prefs(c).edit().putBoolean("on", on)
    if (base != null) e.putString("base", base)
    if (auth != null) e.putString("auth", auth)
    if (push != null) e.putString("push", push)
    if (channel != null) e.putString("channel", channel)
    if (!on) e.remove("auth")
    e.apply()
  }

  fun start(c: Context) {
    val i = Intent(c, KeepAliveService::class.java)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(i) else c.startService(i)
    } catch (e: Exception) { /* Android refused (battery rules): the app starts it again when it is opened */ }
  }
}

/** The phone restarted, or the app was updated: start the line again if it was on. */
class KeepAliveBoot : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val p = KeepAlive.prefs(context)
    if (p.getBoolean("on", false) && !p.getString("auth", "").isNullOrEmpty()) KeepAlive.start(context)
  }
}

/**
 * The fixed line in the notification pane. While it runs, Android keeps the app's process alive, and every 10 seconds
 * the service asks the cafe's server (/api/team/pulse) whether an order is waiting for this phone. A new one rings at
 * once with the phone's own ringtone channel (alarm volume, also on silent), with the same tag as the server's push
 * ("order-<id>"), so the two never show twice. Still waiting after a minute: it rings again.
 */
class KeepAliveService : Service() {
  private var thread: HandlerThread? = null
  private var handler: Handler? = null
  private val rung = HashMap<String, Long>()
  private var waiting = 0
  private var lastOk = 0L

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(LINE) == null) {
      val ch = NotificationChannel(LINE, "Always running (waiting for orders)", NotificationManager.IMPORTANCE_LOW)
      ch.setShowBadge(false)
      ch.setSound(null, null)
      ch.enableVibration(false)
      nm.createNotificationChannel(ch)
    }
    goForeground()
    val t = HandlerThread("pm-keep-alive")
    t.start()
    thread = t
    handler = Handler(t.looper)
    handler?.post(loop)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!KeepAlive.prefs(this).getBoolean("on", false)) { stopSelf(); return START_NOT_STICKY }
    // Android 14 and later let the line be swiped away: the app (or this) puts it back.
    goForeground()
    return START_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // The app was swiped away from the recent apps: the service keeps running.
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    handler?.removeCallbacksAndMessages(null)
    thread?.quitSafely()
    super.onDestroy()
  }

  private fun openApp(): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun icon(): Int {
    val id = resources.getIdentifier("notification_icon", "drawable", packageName)
    return if (id != 0) id else applicationInfo.icon
  }

  private fun line(): Notification {
    val text = when {
      lastOk > 0 && System.currentTimeMillis() - lastOk > 60_000L -> "No internet: orders cannot reach this phone"
      waiting == 1 -> "1 order is waiting"
      waiting > 1 -> "$waiting orders are waiting"
      else -> "Waiting for orders"
    }
    val again = PendingIntent.getService(this, 1, Intent(this, KeepAliveService::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, LINE) else @Suppress("DEPRECATION") Notification.Builder(this)
    b.setSmallIcon(icon())
      .setContentTitle("Pick Me Cafe Staff is running")
      .setContentText(text)
      .setOngoing(true)
      .setShowWhen(false)
      .setDeleteIntent(again)
    openApp()?.let { b.setContentIntent(it) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return b.build()
  }

  private fun goForeground() {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) startForeground(LINE_ID, line(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      else startForeground(LINE_ID, line())
    } catch (e: Exception) { stopSelf() }
  }

  private val loop: Runnable = object : Runnable {
    override fun run() {
      try { check() } catch (e: Exception) { /* next time */ }
      handler?.postDelayed(this, EVERY_MS)
    }
  }

  private fun check() {
    val p = KeepAlive.prefs(this)
    if (!p.getBoolean("on", false)) { stopSelf(); return }
    val base = p.getString("base", "") ?: ""
    val auth = p.getString("auth", "") ?: ""
    if (base.isEmpty() || auth.isEmpty()) return
    val push = p.getString("push", "") ?: ""
    val url = URL(base.trimEnd('/') + "/api/team/pulse" + (if (push.isNotEmpty()) "?t=" + URLEncoder.encode(push, "UTF-8") else ""))
    val c = url.openConnection() as HttpURLConnection
    c.connectTimeout = 8000
    c.readTimeout = 8000
    c.setRequestProperty("X-PM-Auth", auth)
    c.setRequestProperty("Accept", "application/json")
    try {
      val code = c.responseCode
      if (code == 401 || code == 403) { KeepAlive.save(this, false, null, null, null, null); stopSelf(); return }
      if (code != 200) return
      val body = c.inputStream.bufferedReader().use { it.readText() }
      val j = JSONObject(body)
      val was = waiting
      val wasOk = lastOk
      lastOk = System.currentTimeMillis()
      waiting = j.optInt("waiting", 0)
      val list = j.optJSONArray("ring")
      val now = System.currentTimeMillis()
      val seen = HashSet<String>()
      if (list != null) {
        for (n in 0 until list.length()) {
          val o = list.getJSONObject(n)
          val id = o.optString("id")
          if (id.isEmpty()) continue
          seen.add(id)
          val last = rung[id] ?: 0L
          if (now - last >= AGAIN_MS) { ring(o, p.getString("channel", "") ?: ""); rung[id] = now }
        }
      }
      rung.keys.retainAll(seen)
      if (was != waiting || wasOk == 0L) (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(LINE_ID, line())
    } finally { c.disconnect() }
  }

  private fun ring(o: JSONObject, channel: String) {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    // The phone's own ringtone channel (made by the app: "ringa-<tone>" rings on the alarm volume, also on silent).
    var ch = channel
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && (ch.isEmpty() || nm.getNotificationChannel(ch) == null)) ch = if (nm.getNotificationChannel("ringa-classic") != null) "ringa-classic" else "alarm"
    val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, ch) else @Suppress("DEPRECATION") Notification.Builder(this)
    b.setSmallIcon(icon())
      .setContentTitle(o.optString("title", "New order"))
      .setContentText(o.optString("body", ""))
      .setAutoCancel(true)
      .setCategory(Notification.CATEGORY_ALARM)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
    openApp()?.let { b.setContentIntent(it) }
    nm.notify("order-" + o.optString("id"), 0, b.build())
  }
}
