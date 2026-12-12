package expo.modules.pmkeepalive

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Build of 9 Dec 2026 (owner: "in cafe phone, there should be option to keep a permanent notification in notification
 * pane so that app never misses any updates or orders").
 *
 *   start(base, auth, push, channel) -> keeps a fixed line in the notification pane and checks the cafe's server every
 *                                      10 seconds; a new order rings at once on `channel` (the phone's ringtone channel)
 *   stop()                           -> the line goes away, nothing is checked
 *   isOn()                           -> whether it is switched on (it also starts again after the phone restarts)
 *   batteryOk()                      -> Android lets the app run without battery limits
 *   dndOk()                          -> the app may ring during Do Not Disturb
 *   openBattery() / openDnd()        -> the phone's settings pages for those two
 */
class PmKeepAliveModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PmKeepAlive")

    Function("start") { base: String, auth: String, push: String, channel: String ->
      KeepAlive.save(context, true, base, auth, push, channel)
      KeepAlive.start(context)
      true
    }

    Function("stop") {
      KeepAlive.save(context, false, null, null, null, null)
      context.stopService(Intent(context, KeepAliveService::class.java))
      true
    }

    Function("isOn") { KeepAlive.prefs(context).getBoolean("on", false) }

    Function("batteryOk") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("dndOk") {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.isNotificationPolicyAccessGranted
    }

    Function("openBattery") {
      val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + context.packageName))
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { context.startActivity(i) } catch (e: Exception) {
        val j = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        j.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { context.startActivity(j) } catch (e2: Exception) { }
      }
      true
    }

    Function("openDnd") {
      val i = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { context.startActivity(i) } catch (e: Exception) { }
      true
    }
  }
}
