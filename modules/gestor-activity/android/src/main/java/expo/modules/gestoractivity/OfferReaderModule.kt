package expo.modules.gestoractivity

import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OfferReaderModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GestorOfferReader")
    Events("offer")
    OnStartObserving("offer") {
      OfferReaderService.setSink { data -> sendEvent("offer", data) }
    }
    OnStopObserving("offer") { OfferReaderService.setSink(null) }
    Function("connected") { OfferReaderService.connected() }
    Function("openSettings") {
      val context = requireNotNull(appContext.reactContext)
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("arm") { vehicleId: Int, shiftId: Int -> OfferReaderService.arm(vehicleId, shiftId) }
    Function("result") { generation: Int, signal: String, label: String ->
      OfferReaderService.result(generation, signal, label)
    }
  }
}
