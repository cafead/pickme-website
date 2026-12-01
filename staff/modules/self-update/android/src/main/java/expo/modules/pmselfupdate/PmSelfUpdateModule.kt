package expo.modules.pmselfupdate

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

private const val PREFS = "pm_self_update"

/**
 * The staff app updates itself (staff app 1.14). Android 12 and later let an app install a newer version of ITSELF
 * with nobody tapping "Install", when it asks for that and holds UPDATE_PACKAGES_WITHOUT_USER_ACTION.
 *   canSilent()     -> true on Android 12+ when the app is allowed to install apps
 *   prepare(path)   -> copies the downloaded APK into an install session; gives the session's number
 *   commit(id)      -> installs it (the app is closed and replaced by Android)
 *   takeResult()    -> "" | "ok" | "ask" (Android wanted a tap after all) | "failed: ..."; read once, then forgotten
 *   clear()         -> drops install sessions that were never used (they keep a copy of the APK)
 */
class PmSelfUpdateModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun dropSessions() {
    val installer = context.packageManager.packageInstaller
    for (s in installer.mySessions) {
      try { installer.abandonSession(s.sessionId) } catch (e: Exception) { }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PmSelfUpdate")

    Function("canSilent") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && context.packageManager.canRequestPackageInstalls()
    }

    AsyncFunction("prepare") { path: String ->
      val file = File(path.removePrefix("file://"))
      if (!file.exists() || file.length() < 1000000L) throw CodedException("NO_FILE", "The update file is missing.", null)
      val installer = context.packageManager.packageInstaller
      dropSessions()
      val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
      params.setAppPackageName(context.packageName)
      params.setSize(file.length())
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
      val id = installer.createSession(params)
      try {
        installer.openSession(id).use { session ->
          session.openWrite("base.apk", 0, file.length()).use { out ->
            file.inputStream().use { input -> input.copyTo(out, 65536) }
            session.fsync(out)
          }
        }
      } catch (e: Exception) {
        try { installer.abandonSession(id) } catch (x: Exception) { }
        throw CodedException("COPY_FAILED", "The update could not be made ready: " + (e.message ?: "unknown"), e)
      }
      id
    }

    AsyncFunction("commit") { id: Int ->
      val installer = context.packageManager.packageInstaller
      val session = try { installer.openSession(id) } catch (e: Exception) { throw CodedException("NO_SESSION", "The update has to be made ready again.", e) }
      val intent = Intent(context, UpdateReceiver::class.java).setAction("np.com.pickmecafe.staff.UPDATE_STATUS")
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
      val pending = PendingIntent.getBroadcast(context, id, intent, flags)
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("result", "").apply()
      session.commit(pending.intentSender)
      session.close()
      true
    }

    Function("takeResult") {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val r = prefs.getString("result", "") ?: ""
      if (r.isNotEmpty()) prefs.edit().putString("result", "").apply()
      r
    }

    Function("clear") {
      dropSessions()
      true
    }
  }
}

/** What Android answers about the install. A silent update usually ends the app before "success" arrives here. */
class UpdateReceiver : BroadcastReceiver() {
  @Suppress("DEPRECATION")
  override fun onReceive(context: Context, intent: Intent) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      // This phone wants a tap after all (its own rule): show Android's question when the app is on the screen.
      prefs.edit().putString("result", "ask").apply()
      val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
      if (confirm != null) {
        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { context.startActivity(confirm) } catch (e: Exception) { }
      }
    } else if (status == PackageInstaller.STATUS_SUCCESS) {
      prefs.edit().putString("result", "ok").apply()
    } else {
      val why = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: status.toString()
      prefs.edit().putString("result", "failed: $why").apply()
    }
  }
}

/** Runs in the NEW version right after the update: opens the app again where Android allows it, and leaves a notice to tap. */
class ReplacedReceiver : BroadcastReceiver() {
  @Suppress("DEPRECATION")
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try { context.startActivity(launch) } catch (e: Exception) { }
    try {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) manager.createNotificationChannel(NotificationChannel("app-updated", "App updated", NotificationManager.IMPORTANCE_HIGH))
      var icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      if (icon == 0) icon = android.R.drawable.stat_sys_download_done
      val open = PendingIntent.getActivity(context, 7, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, "app-updated") else Notification.Builder(context)
      builder.setSmallIcon(icon).setContentTitle("Pick Me Cafe Staff is updated").setContentText("Tap to open the app again.").setContentIntent(open).setAutoCancel(true)
      manager.notify(7701, builder.build())
    } catch (e: Exception) { }
  }
}
