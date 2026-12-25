package org.noderednodes.familydashboard;

import java.io.*;
import java.util.Scanner;
import org.json.*;

import android.content.Context;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.media.tv.TvContract;
import android.net.Uri;
import android.widget.Toast;

// Only an explicit selection on the remote or the reminder can launch a destination.
final class Watch {
    private static Intent view(Uri uri, String player) {
        return new Intent(Intent.ACTION_VIEW).setPackage(player.isEmpty()?null:player)
            .setDataAndType(uri, TvContract.Channels.CONTENT_ITEM_TYPE);
    }
    private static Intent target(Context activity,String id) throws IOException,JSONException {
        JSONObject device;
        try (InputStream input=activity.getAssets().open("device.json");
             Scanner scanner=new Scanner(input,"UTF-8").useDelimiter("\\A")) {
            device=new JSONObject(scanner.next());
        }
        String tuner=device.getString("tunerPackage");
        if(id.matches("ch([1-9]|10|11)")){
            long channel=device.getJSONObject("channels").optLong(id,0);
            return channel>0?view(TvContract.buildChannelUri(channel),tuner):null;
        }
        String pkg;
        switch (id) {
            case "ps5":
                String input=device.getString("ps5Input");
                return input.isEmpty()?null:view(TvContract.buildChannelUriForPassthroughInput(input),device.getString("inputPackage"));
            case "inputs": return new Intent("com.android.tv.action.VIEW_INPUTS").setPackage(device.optString("inputPackage","").isEmpty()?null:device.getString("inputPackage"));
            case "guide": return new Intent("com.android.tv.action.VIEW_EPG_EU").setPackage(tuner.isEmpty()?null:tuner);
            case "live":
                if(tuner.isEmpty())return new Intent(Intent.ACTION_VIEW,TvContract.Channels.CONTENT_URI);
                pkg=tuner;break;
            case "disney": pkg="com.disney.disneyplus"; break;
            case "netflix": pkg="com.netflix.ninja"; break;
            case "max": pkg="com.wbd.stream"; break;
            case "dr": pkg="dk.dr.tvplayer"; break;
            case "youtube": pkg="com.google.android.youtube.tv"; break;
            case "pluto": pkg="tv.pluto.android"; break;
            case "spotify": pkg="com.spotify.tv.android"; break;
            case "remoteplay": pkg="com.playstation.remoteplay.tv"; break;
            default: return null;
        }
        return activity.getPackageManager().getLeanbackLaunchIntentForPackage(pkg);
    }
    static void launch(Context activity, String id) {
        try {
            Intent intent = target(activity,id);
            if (intent != null) {
                activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            }
        } catch (ActivityNotFoundException | SecurityException | IOException | JSONException unavailable) {
            // Keep the user's selection so another source is one keypress away.
        }
        Toast.makeText(activity,"Kan ikke åbne denne kilde på TV’et",Toast.LENGTH_LONG).show();
    }
}
