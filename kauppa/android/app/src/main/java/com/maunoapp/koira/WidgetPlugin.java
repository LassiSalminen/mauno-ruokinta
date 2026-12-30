package com.maunoapp.koira;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

/** Sovellus päivittää widgetin ja pyytää sen lisäämistä kotinäytölle. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void refresh(PluginCall call) {
        MealWidget.updateAll(getContext());
        call.resolve();
    }

    /** Laitetunnus perheen ilmoituksia varten, tai tyhjä, jos Firebasea ei ole määritetty. */
    @PluginMethod
    public void pushToken(PluginCall call) {
        if (FirebaseApp.getApps(getContext()).isEmpty()) {
            call.resolve(new JSObject());
            return;
        }
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
            JSObject r = new JSObject();
            if (t.isSuccessful()) r.put("token", t.getResult());
            else r.put("error", String.valueOf(t.getException()));
            call.resolve(r);
        });
    }

    @PluginMethod
    public void add(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        boolean ok = m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(getContext(), MealWidget.class), null, null);
        JSObject r = new JSObject();
        r.put("ok", ok);
        call.resolve(r);
    }
}
