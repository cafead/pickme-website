package expo.modules.pmclassicprinter

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

/**
 * Prints on the cafe's receipt printer over classic Bluetooth (serial port profile), the way Loyverse and RawBT
 * do. The printer must be paired in the phone's Bluetooth settings first.
 *   paired()               -> [{ id: "AA:BB:..", name: "Printer" }]
 *   print(address, base64) -> sends the bytes in pieces of 512, then closes
 */
class PmClassicPrinterModule : Module() {
  private val spp: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun adapter(): BluetoothAdapter {
    val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    val a = manager?.adapter ?: throw CodedException("NO_BLUETOOTH", "This phone has no Bluetooth.", null)
    if (!a.isEnabled) throw CodedException("BLUETOOTH_OFF", "Turn Bluetooth on, then print again.", null)
    return a
  }

  @SuppressLint("MissingPermission")
  override fun definition() = ModuleDefinition {
    Name("PmClassicPrinter")

    AsyncFunction("paired") {
      try {
        adapter().bondedDevices.map { d -> mapOf("id" to d.address, "name" to (d.name ?: d.address)) }
      } catch (e: SecurityException) {
        throw CodedException("NO_PERMISSION", "Allow \"Nearby devices\" for Pick Me Cafe Staff in the phone settings, then try again.", e)
      }
    }

    AsyncFunction("print") { address: String, data: String ->
      val bytes = Base64.decode(data, Base64.DEFAULT)
      var socket: BluetoothSocket? = null
      try {
        val a = adapter()
        val device = a.getRemoteDevice(address)
        try { a.cancelDiscovery() } catch (e: Exception) { }
        socket = try {
          val s = device.createRfcommSocketToServiceRecord(spp)
          s.connect()
          s
        } catch (first: Exception) {
          // Some printers only take the "insecure" kind of connection.
          val s = device.createInsecureRfcommSocketToServiceRecord(spp)
          s.connect()
          s
        }
        val out = socket!!.outputStream
        var i = 0
        while (i < bytes.size) {
          val n = minOf(512, bytes.size - i)
          out.write(bytes, i, n)
          out.flush()
          i += n
          Thread.sleep(20)
        }
        // Let the printer take the last bytes before the connection closes.
        Thread.sleep(600)
      } catch (e: SecurityException) {
        throw CodedException("NO_PERMISSION", "Allow \"Nearby devices\" for Pick Me Cafe Staff in the phone settings, then print again.", e)
      } catch (e: CodedException) {
        throw e
      } catch (e: Exception) {
        throw CodedException("PRINT_FAILED", e.message ?: "The printer did not answer.", e)
      } finally {
        try { socket?.close() } catch (e: Exception) { }
      }
      true
    }
  }
}
