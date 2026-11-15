package expo.modules.gestoractivity

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.google.android.gms.location.ActivityRecognition
import com.google.android.gms.location.ActivityTransition
import com.google.android.gms.location.ActivityTransitionRequest
import com.google.android.gms.location.DetectedActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Etapa 3: observação nativa, sem alterar gatilhos ou distâncias do GPS. */
class GestorActivityModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GestorActivityRecognition")

    AsyncFunction("startMonitoring") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(mapOf("registered" to false, "reason" to "no_context"))
      } else if (!hasPermission(context)) {
        promise.resolve(mapOf("registered" to false, "reason" to "permission_denied"))
      } else {
        val transitions = listOf(
          transition(DetectedActivity.IN_VEHICLE, ActivityTransition.ACTIVITY_TRANSITION_ENTER),
          transition(DetectedActivity.IN_VEHICLE, ActivityTransition.ACTIVITY_TRANSITION_EXIT),
          transition(DetectedActivity.STILL, ActivityTransition.ACTIVITY_TRANSITION_ENTER),
          transition(DetectedActivity.STILL, ActivityTransition.ACTIVITY_TRANSITION_EXIT)
        )
        ActivityRecognition.getClient(context)
          .requestActivityTransitionUpdates(ActivityTransitionRequest(transitions), pendingIntent(context))
          .addOnSuccessListener {
            prefs(context).edit().putBoolean("registered", true).apply()
            promise.resolve(mapOf("registered" to true, "reason" to "ok"))
          }
          .addOnFailureListener { err ->
            prefs(context).edit().putBoolean("registered", false).apply()
            promise.resolve(mapOf("registered" to false, "reason" to (err.message ?: "registration_failed")))
          }
      }
    }

    AsyncFunction("stopMonitoring") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(false)
      } else {
        ActivityRecognition.getClient(context)
          .removeActivityTransitionUpdates(pendingIntent(context))
          .addOnSuccessListener {
            prefs(context).edit().putBoolean("registered", false).apply()
            promise.resolve(true)
          }
          .addOnFailureListener { err ->
            // O monitoramento GPS segue independente em caso de falha.
            promise.reject("ACTIVITY_STOP_FAILED", err.message ?: "Falha ao remover transições", err)
          }
      }
    }

    Function("getEventsJson") {
      val context = appContext.reactContext
      if (context == null) "[]" else prefs(context).getString(ActivityTransitionReceiver.KEY_EVENTS, "[]") ?: "[]"
    }

    Function("getStatus") {
      val context = appContext.reactContext
      mapOf(
        "available" to (context != null),
        "permissionGranted" to (context != null && hasPermission(context)),
        "registered" to (context != null && prefs(context).getBoolean("registered", false))
      )
    }
  }

  private fun transition(type: Int, action: Int) = ActivityTransition.Builder()
    .setActivityType(type)
    .setActivityTransition(action)
    .build()

  private fun prefs(context: Context) = context.getSharedPreferences(
    ActivityTransitionReceiver.STORE, Context.MODE_PRIVATE
  )

  private fun pendingIntent(context: Context): PendingIntent {
    // Intenção EXPLÍCITA e receiver não exportado: compatível com Android 14+.
    val intent = Intent(context, ActivityTransitionReceiver::class.java)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
    return PendingIntent.getBroadcast(context, 42781, intent, flags)
  }

  private fun hasPermission(context: Context): Boolean {
    val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      Manifest.permission.ACTIVITY_RECOGNITION
    } else {
      "com.google.android.gms.permission.ACTIVITY_RECOGNITION"
    }
    return context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
  }
}
