package expo.modules.gestoractivity

import android.accessibilityservice.AccessibilityService
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.TextView

class OfferReaderService : AccessibilityService() {
  companion object {
    private const val UBER = "com.ubercab.driver"
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var service: OfferReaderService? = null
    private var sink: ((Map<String, Any>) -> Unit)? = null
    private var vehicle = 0
    private var shift = 0
    private var generation = 0

    fun connected() = service != null
    fun arm(v: Int, s: Int) { main.post {
      if (vehicle != v || shift != s) {
        vehicle = v
        shift = s
        service?.reset()
        service?.schedule()
      }
    } }
    fun setSink(listener: ((Map<String, Any>) -> Unit)?) { main.post {
      sink = listener
      service?.reset()
      service?.schedule()
    } }
    fun result(id: Int, signal: String, label: String) { main.post {
      val reader = service ?: return@post
      if (generation != id || shift <= 0) return@post
      // Conferir a janela novamente, pois a oferta pode ter sumido durante o cálculo.
      reader.refresh()
      if (generation == id && reader.signature != null) reader.draw(signal, label)
    } }
  }

  private var overlay: TextView? = null
  private var signature: String? = null
  private var lastRequest = 0L
  private val poll = Runnable { refresh() }
  private val manager get() = getSystemService(WINDOW_SERVICE) as WindowManager
  private fun dp(n: Int) = (resources.displayMetrics.density * n).toInt()

  override fun onServiceConnected() {
    super.onServiceConnected()
    service = this
    schedule()
  }
  override fun onInterrupt() = reset()
  override fun onDestroy() {
    reset()
    if (service === this) service = null
    super.onDestroy()
  }
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event?.packageName?.toString() == UBER) schedule()
  }
  private fun schedule() {
    if (shift > 0 && vehicle > 0 && sink != null && !pollPending) {
      pollPending = true
      main.postDelayed(poll, 100)
    }
  }
  private var pollPending = false
  private fun reset() {
    main.removeCallbacks(poll)
    pollPending = false
    generation++
    signature = null
    hide()
  }
  private fun refresh() {
    main.removeCallbacks(poll)
    pollPending = false
    if (shift <= 0 || vehicle <= 0 || sink == null) { reset(); return }
    val root = rootInActiveWindow
    if (root == null || root.packageName?.toString() != UBER) { reset(); return }
    val card = readSingleCard(root)
    if (signature != card) {
      generation++
      signature = card
      lastRequest = 0
      hide()
    }
    if (card != null && (lastRequest == 0L || (overlay == null && SystemClock.elapsedRealtime() - lastRequest > 1500))) {
      lastRequest = SystemClock.elapsedRealtime()
      sink?.invoke(mapOf("tokens" to card, "generation" to generation, "vehicleId" to vehicle, "shiftId" to shift))
    }
    if (card != null) {
      pollPending = true
      main.postDelayed(poll, 450)
    }
  }
  private fun readSingleCard(root: AccessibilityNodeInfo): String? {
    var remaining = 400
    var incomplete = false
    fun visit(node: AccessibilityNodeInfo, depth: Int): OfferScope {
      if (!node.isVisibleToUser) return OfferScope()
      if (--remaining < 0 || depth > 35) {
        incomplete = true
        return OfferScope()
      }
      val children = ArrayList<OfferScope>()
      for (index in 0 until node.childCount) {
        if (incomplete) break
        node.getChild(index)?.let { children.add(visit(it, depth + 1)) }
      }
      val labels = listOf(node.text, node.contentDescription)
        .mapNotNull { it?.toString()?.take(2048) }.distinct().filter(OfferTokens::relevant)
      val list = node.collectionInfo != null || node.className?.toString() in
        setOf("android.widget.ListView", "androidx.recyclerview.widget.RecyclerView")
      return OfferScope.merge(children, labels, list)
    }
    val scene = visit(root, 0)
    return if (incomplete || scene.ambiguous || scene.actions != 1) null else scene.card
  }

  private fun hide() {
    overlay?.let { runCatching { manager.removeViewImmediate(it) } }
    overlay = null
  }
  private fun draw(signal: String, label: String) {
    val background = when (signal) {
      "verde" -> "#166534"
      "amarelo" -> "#854D0E"
      "vermelho" -> "#991B1B"
      "insuficiente" -> "#374151"
      else -> { hide(); return }
    }
    val view = overlay ?: TextView(this).apply {
      textSize = 15f
      setPadding(dp(12), dp(8), dp(12), dp(8))
      setTextColor(Color.WHITE)
      importantForAccessibility = TextView.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    view.text = label
    view.background = GradientDrawable().apply {
      cornerRadius = dp(12).toFloat()
      setColor(Color.parseColor(background))
    }
    if (overlay == null) {
      val params = WindowManager.LayoutParams(-2, -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
        PixelFormat.TRANSLUCENT).apply { gravity = Gravity.TOP or Gravity.START; x = dp(8); y = dp(44) }
      if (runCatching { manager.addView(view, params) }.isSuccess) overlay = view
    }
  }
}
