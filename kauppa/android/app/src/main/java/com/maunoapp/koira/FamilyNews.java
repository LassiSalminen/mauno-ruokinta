package com.maunoapp.koira;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Perheen uutinen toimii myös, kun sovellus on kiinni: muistutus pois, widget ajan tasalle ja ilmoitus näkyviin. */
final class FamilyNews {

    private static final String CHANNEL = "perhe";

    static void handle(Context c, Map<String, String> d) {
        try {
            String type = d.get("type"), who = d.get("name"), day = d.get("day");
            int slot = Integer.parseInt(d.get("slot"));
            boolean feed = "feed".equals(type);
            if (!feed && !"undo".equals(type)) return;
            String at = new SimpleDateFormat("HH.mm", Locale.ROOT).format(new Date(Long.parseLong(d.get("at"))));
            SharedPreferences p = c.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
            String raw = p.getString("widget", null);
            if (raw == null) return;
            JSONObject s = new JSONObject(raw);
            String pid = d.get("pet") == null ? "0" : d.get("pet");
            JSONArray pets = MealWidget.pets(s);
            JSONObject pet = null;
            for (int i = 0; i < pets.length(); i++) if (pid.equals(pets.getJSONObject(i).optString("id", "0"))) pet = pets.getJSONObject(i);
            if (pet == null) return;
            String what = "lisäannoksen " + (d.get("cups") == null ? d.get("g") + " g" : "(kuppeja: " + d.get("cups").replace('.', ',') + ")");
            if (slot >= 0) {
                if (slot >= pet.getJSONArray("meals").length()) return;
                JSONObject meal = pet.getJSONArray("meals").getJSONObject(slot);
                what = meal.getString("name").toLowerCase(Locale.ROOT).replaceAll("ruoka$", "ruoan").replaceAll("lounas$", "lounaan").replaceAll("välipala$", "välipalan");
                String today = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
                if (today.equals(day)) {
                    if (!today.equals(s.getString("day"))) {
                        s.put("day", today);
                        for (int i = 0; i < pets.length(); i++) pets.getJSONObject(i).put("done", new JSONObject());
                    }
                    if (feed) pet.getJSONObject("done").put(String.valueOf(slot), at + " " + who);
                    else pet.getJSONObject("done").remove(String.valueOf(slot));
                    p.edit().putString("widget", s.toString()).commit();
                    MealWidget.updateAll(c);
                }
                if (feed) cancelReminder(c, day, meal.getString("time"), slot, pid);
            }
            show(c, pet.getString("dog"), feed ? who + " antoi " + what + " klo " + at : who + " perui kirjauksen: " + what, (pid + day + slot).hashCode());
        } catch (Exception e) {
            android.util.Log.w("Mauno", "perheen ilmoitus", e);
        }
    }

    /** Sama tunnus kuin www/logic.js: notifId. */
    private static void cancelReminder(Context c, String day, String time, int slot, String pid) throws Exception {
        long t = new SimpleDateFormat("yyyy-MM-dd HH.mm", Locale.ROOT).parse(day + " " + time).getTime();
        int id = (pid + "|" + Math.round(t / 60000.0) + "|" + slot).hashCode() & 0x7fffffff;
        PendingIntent pi = PendingIntent.getBroadcast(c, id, new Intent(c, TimedNotificationPublisher.class), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_MUTABLE);
        if (pi != null) {
            ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(pi);
            pi.cancel();
        }
        NotificationManagerCompat.from(c).cancel(id);
    }

    private static void show(Context c, String title, String text, int id) {
        if (android.os.Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        c.getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CHANNEL, "Perheen kirjaukset", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 1, new Intent(Intent.ACTION_MAIN, null, c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        NotificationManagerCompat.from(c).notify("perhe", id, new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_stat_tassu).setColor(0xFF4B8431)
            .setContentTitle(title).setContentText(text).setContentIntent(open).setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).build());
    }
}
