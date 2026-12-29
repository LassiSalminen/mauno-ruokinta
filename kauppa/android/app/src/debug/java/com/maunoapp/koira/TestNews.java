package com.maunoapp.koira;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.HashMap;
import java.util.Map;

public class TestNews extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent i) {
        Map<String, String> d = new HashMap<>();
        for (String k : i.getExtras().keySet()) d.put(k, i.getStringExtra(k));
        FamilyNews.handle(c, d);
    }
}
