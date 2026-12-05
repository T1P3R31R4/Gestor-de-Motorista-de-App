package expo.modules.gestoractivity;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Resumo de uma subárvore visível. Somente tokens numéricos saem do leitor. */
final class OfferScope {
  final List<String> labels = new ArrayList<>();
  int actions;
  String card;
  boolean hasFare, bounded, ambiguous;

  static OfferScope merge(List<OfferScope> children, List<String> own, boolean collection) {
    OfferScope scope = new OfferScope();
    OfferScope anchor = null;
    int fareBranches = 0;
    int relevantBranches = 0;
    for (OfferScope child : children) {
      scope.ambiguous |= child.ambiguous;
      scope.actions += child.actions;
      if (child.actions == 1) anchor = child;
      if (child.hasFare) fareBranches++;
      if (!child.labels.isEmpty()) relevantBranches++;
      scope.labels.addAll(child.labels);
    }
    for (String label : own) {
      scope.actions = Math.max(scope.actions, OfferTokens.actions(label));
      if (OfferTokens.fields(Collections.singletonList(label)).fares > 1) scope.ambiguous = true;
      String inherited = OfferTokens.join(scope.labels).toLowerCase(Locale.ROOT);
      String normalized = label.toLowerCase(Locale.ROOT);
      if (inherited.contains(normalized)) continue;
      if (!inherited.isEmpty() && normalized.contains(inherited)) scope.labels.clear();
      scope.labels.add(label);
    }
    OfferTokens.Fields fields = OfferTokens.fields(scope.labels);
    scope.hasFare = fields.fares > 0;
    scope.ambiguous |= scope.actions > 1 || fareBranches > 1;
    if (collection && relevantBranches > 1) scope.ambiguous = true;
    if (scope.ambiguous || scope.actions != 1) return scope;
    if (anchor != null && (anchor.bounded || collection)) {
      scope.card = anchor.card;
      scope.bounded = true;
    } else {
      scope.card = fields.tokens;
      scope.bounded = fields.complete() || collection;
    }
    return scope;
  }
}
