package com.maunoapp.koira;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Toinen perheenjäsen antoi ruoan tai perui kirjauksen. */
public class PushService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(RemoteMessage m) {
        FamilyNews.handle(this, m.getData());
    }
}
