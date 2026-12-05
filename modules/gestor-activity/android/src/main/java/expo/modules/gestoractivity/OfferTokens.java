package expo.modules.gestoractivity;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class OfferTokens {
  private static final Pattern ACTION = Pattern.compile(
      "\\b(?:tenho interesse|aceitar(?: corrida| viagem)?)\\b", Pattern.CASE_INSENSITIVE);
  private static final Pattern TOKEN = Pattern.compile(
      "R\\$\\s*\\d[\\d.,]*(?:\\s*/\\s*(?:km|min|h))?|\\b\\d+(?:[.,]\\d+)?\\s*(?:minutos?|mins?|quilômetros?|km|metros?|m|horas?|h)\\b",
      Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
  private static final Pattern TIME = Pattern.compile("\\d.*(?:minutos?|mins?)", Pattern.CASE_INSENSITIVE);
  private static final Pattern DISTANCE = Pattern.compile("\\d.*(?:quilômetros?|km|metros?|m)", Pattern.CASE_INSENSITIVE);

  static String join(List<String> labels) {
    StringBuilder joined = new StringBuilder();
    for (String label : labels) {
      if (joined.length() > 0) joined.append(' ');
      joined.append(label);
    }
    return joined.toString();
  }

  static boolean relevant(String label) {
    return ACTION.matcher(label).find() || TOKEN.matcher(label).find();
  }

  static int actions(String label) {
    int count = 0;
    Matcher matcher = ACTION.matcher(label);
    while (matcher.find()) count++;
    return count;
  }

  static final class Fields {
    int fares, times, distances;
    String tokens;
    boolean complete() { return fares > 0 && times >= 2 && distances >= 2; }
  }

  static Fields fields(List<String> labels) {
    Matcher matcher = TOKEN.matcher(join(labels).replace('\u00a0', ' '));
    StringBuilder tokens = new StringBuilder();
    Fields fields = new Fields();
    for (int i = 0; matcher.find(); i++) {
      String value = matcher.group();
      if (value.regionMatches(true, 0, "R$", 0, 2) && !value.contains("/")) fields.fares++;
      else if (TIME.matcher(value).matches()) fields.times++;
      else if (DISTANCE.matcher(value).matches()) fields.distances++;
      if (i < 32) {
        if (i > 0) tokens.append('|');
        tokens.append(value);
      }
    }
    if (tokens.length() > 0) fields.tokens = tokens.toString();
    return fields;
  }
}
