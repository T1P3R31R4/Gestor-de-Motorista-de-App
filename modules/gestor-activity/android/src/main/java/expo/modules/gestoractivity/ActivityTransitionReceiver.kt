package expo.modules.gestoractivity

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import com.google.android.gms.location.ActivityTransition
import com.google.android.gms.location.ActivityTransitionResult
import com.google.android.gms.location.DetectedActivity
import org.json.JSONArray
import org.json.JSONObject

/** Recebe eventos mesmo quando a interface React Native está encerrada.
 *  NÃO inicia GPS, serviços ou atividades: persiste somente o evento. */
class ActivityTransitionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (!ActivityTransitionResult.hasResult(intent)) return
    val result = ActivityTransitionResult.extractResult(intent) ?: return
    val nowElapsed = SystemClock.elapsedRealtimeNanos()
    val nowWall = System.currentTimeMillis()
    val prefs = context.getSharedPreferences(STORE, Context.MODE_PRIVATE)

    synchronized(LOCK) {
      val previous = try {
        JSONArray(prefs.getString(KEY_EVENTS, "[]") ?: "[]")
      } catch (_: Exception) {
        JSONArray()
      }
      val all = ArrayList<JSONObject>()
      for (i in 0 until previous.length()) {
        previous.optJSONObject(i)?.let { all.add(it) }
      }
      for (event in result.transitionEvents) {
        val activity = when (event.activityType) {
          DetectedActivity.IN_VEHICLE -> "IN_VEHICLE"
          DetectedActivity.STILL -> "STILL"
          else -> continue
        }
        val transition = when (event.transitionType) {
          ActivityTransition.ACTIVITY_TRANSITION_ENTER -> "ENTER"
          ActivityTransition.ACTIVITY_TRANSITION_EXIT -> "EXIT"
          else -> continue
        }
        // A API utiliza relógio monotônico; convertemos para wall-clock
        // apenas para correlacionar com os pontos GPS do SQLite.
        val ageMs = ((nowElapsed - event.elapsedRealTimeNanos) / 1_000_000L).coerceAtLeast(0L)
        val at = (nowWall - ageMs).coerceAtMost(nowWall)
        all.add(JSONObject().apply {
          put("activity", activity)
          put("transition", transition)
          put("timestamp", at)
        })
      }
      val keepAfter = nowWall - 24L * 60L * 60L * 1000L
      val recent = all.filter { it.optLong("timestamp", 0L) >= keepAfter }
        .sortedBy { it.optLong("timestamp", 0L) }
        .takeLast(80)
      val output = JSONArray()
      recent.forEach { output.put(it) }
      // commit(): síncrono para persistir antes de o receiver terminar.
      prefs.edit().putString(KEY_EVENTS, output.toString()).commit()
    }
  }

  companion object {
    const val STORE = "gestor_activity_recognition"
    const val KEY_EVENTS = "recent_events"
    val LOCK = Any()
  }
}
