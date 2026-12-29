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

/** Widget: onko koira syönyt, ja seuraavan aterian kirjaus. Lukee sovelluksen tallentaman avaimen "widget". */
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

    private static PendingIntent open(Context c, String url) {
        Intent i = new Intent(url == null ? Intent.ACTION_MAIN : Intent.ACTION_VIEW, url == null ? null : Uri.parse(url), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static RemoteViews views(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_ateria);
        String title = c.getString(R.string.app_name), line = c.getString(R.string.widget_avaa), button = null, url = null;
        try {
            String raw = c.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("widget", null);
            JSONObject s = raw == null ? null : new JSONObject(raw);
            if (s != null) {
                String day = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
                JSONArray meals = s.getJSONArray("meals");
                // Eilisen kirjaukset eivät näy tänään, vaikka sovellusta ei olisi avattu.
                JSONObject done = day.equals(s.getString("day")) ? s.getJSONObject("done") : new JSONObject();
                title = s.getString("dog");
                line = null;
                for (int i = 0; i < meals.length(); i++) {
                    JSONObject m = meals.getJSONObject(i);
                    String d = done.optString(String.valueOf(i), "");
                    if (!d.isEmpty()) line = "✅ " + m.getString("name") + " " + d;
                    else if (url == null) {
                        button = m.getString("name");
                        url = "com.maunoapp.koira://anna/" + day + "/" + i;
                        if (line == null) line = m.getString("name") + " klo " + m.getString("time");
                    }
                }
                if (url == null) line = c.getString(R.string.widget_kaikki);
            }
        } catch (Exception e) {
            url = null;
        }
        v.setTextViewText(R.id.w_nimi, title);
        v.setTextViewText(R.id.w_rivi, line);
        v.setViewVisibility(R.id.w_nappi, url == null ? View.GONE : View.VISIBLE);
        if (url != null) {
            v.setTextViewText(R.id.w_nappi, c.getString(R.string.widget_anna, button));
            v.setOnClickPendingIntent(R.id.w_nappi, open(c, url));
        }
        v.setOnClickPendingIntent(R.id.w_tausta, open(c, null));
        return v;
    }
}
