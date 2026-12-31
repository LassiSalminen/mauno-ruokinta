package com.maunoapp.koira;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget: seuraava antamatta oleva ateria kaikista lemmikeistä, ja sen kirjaus. Lukee sovelluksen tallentaman avaimen "widget". */
public class MealWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c));
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, MealWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, views(c));
    }

    /** Ennen versiota 0.8.0 tallennettu tieto koski yhtä koiraa. */
    static JSONArray pets(JSONObject s) throws org.json.JSONException {
        return s.has("pets") ? s.getJSONArray("pets") : new JSONArray().put(s);
    }

    /** Muu kieli kuin suomi: sovellus tallentaa tekstit kohtaan "l". Suomeksi kohtaa ei ole. */
    static String txt(JSONObject s, String key, String fi, Object... a) {
        JSONObject l = s.optJSONObject("l");
        String t = l == null ? fi : l.optString(key, fi);
        for (int i = 0; i < a.length; i++) t = t.replace("{" + i + "}", String.valueOf(a[i]));
        return t;
    }

    /** Kellonajat tallennetaan muodossa 17.00, ja osa kielistä näyttää ne muodossa 17:00. */
    static String clock(JSONObject s, String t) {
        return t.replaceFirst("^(\\d\\d)\\.(\\d\\d)", "$1" + txt(s, "sep", ".") + "$2");
    }

    private static PendingIntent open(Context c, String url) {
        Intent i = new Intent(url == null ? Intent.ACTION_MAIN : Intent.ACTION_VIEW, url == null ? null : Uri.parse(url), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static RemoteViews views(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_ateria);
        String title = c.getString(R.string.app_name), line = c.getString(R.string.widget_avaa), button = null, url = null, give = c.getString(R.string.widget_anna);
        try {
            String raw = c.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("widget", null);
            JSONObject s = raw == null ? null : new JSONObject(raw);
            if (s != null) {
                give = txt(s, "given", "{0} annettu").replace("{0}", "%s");
                String day = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
                JSONArray pets = pets(s);
                boolean many = pets.length() > 1;
                String next = null, last = null, names = "";
                int total = 0, given = 0;
                for (int p = 0; p < pets.length(); p++) {
                    JSONObject pet = pets.getJSONObject(p);
                    JSONArray meals = pet.getJSONArray("meals");
                    names += (p == 0 ? "" : ", ") + pet.getString("dog");
                    // Eilisen kirjaukset eivät näy tänään, vaikka sovellusta ei olisi avattu.
                    JSONObject done = day.equals(s.getString("day")) ? pet.getJSONObject("done") : new JSONObject();
                    for (int i = 0; i < meals.length(); i++) {
                        JSONObject m = meals.getJSONObject(i);
                        String d = done.optString(String.valueOf(i), "");
                        total++;
                        if (!d.isEmpty()) {
                            given++;
                            last = "✅ " + m.getString("name") + " " + clock(s, d);
                        } else if (next == null || m.getString("time").compareTo(next) < 0) {
                            next = m.getString("time");
                            title = pet.getString("dog");
                            button = (many ? title + ": " : "") + (many ? m.getString("name").toLowerCase(Locale.ROOT) : m.getString("name"));
                            line = txt(s, "at", "{0} klo {1}", m.getString("name"), clock(s, next));
                            url = "com.maunoapp.koira://anna/" + day + "/" + pet.optString("id", "0") + "/" + i;
                        }
                    }
                }
                if (url == null) {
                    title = names;
                    line = "✅ " + txt(s, "all", "Kaikki ruoat annettu tänään");
                } else if (many) line += " · " + given + "/" + total;
                else if (last != null) line = last;
            }
        } catch (Exception e) {
            url = null;
        }
        v.setTextViewText(R.id.w_nimi, title);
        v.setTextViewText(R.id.w_rivi, line);
        v.setViewVisibility(R.id.w_nappi, url == null ? View.GONE : View.VISIBLE);
        if (url != null) {
            v.setTextViewText(R.id.w_nappi, give.replace("%s", button));
            v.setOnClickPendingIntent(R.id.w_nappi, open(c, url));
        }
        v.setOnClickPendingIntent(R.id.w_tausta, open(c, null));
        return v;
    }
}
