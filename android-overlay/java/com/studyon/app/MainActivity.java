package com.studyon.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StudyOnPlugin.class);
        super.onCreate(savedInstanceState);
        try {
            // 공부 화면의 유튜브/소리가 터치 없이도 재생되도록 (데스크톱 앱과 같은 동작)
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        } catch (Exception ignored) {
        }
    }
}
