package org.noderednodes.familydashboard;
import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import java.util.List;

final class MatchCard {
    private final Context context;
    private LinearLayout overlay;
    private TextView lineup,names;
    private Pitch pitch;
    private Button other;
    private List<Lineups.XI> teams;
    private int index;
    MatchCard(Context c){context=c;}
    private int dp(int px){return Math.round(px*context.getResources().getDisplayMetrics().density);}
    private GradientDrawable shape(int color,int border){
        GradientDrawable bg=new GradientDrawable();bg.setCornerRadius(dp(12));bg.setColor(color);
        if(border!=0)bg.setStroke(dp(2),border);return bg;
    }
    private TextView line(String message,int size,int color){
        TextView v=new TextView(context);v.setText(message);v.setTextColor(color);v.setTextSize(size);
        v.setSingleLine();v.setEllipsize(android.text.TextUtils.TruncateAt.END);
        v.setIncludeFontPadding(false);v.setPadding(0,0,0,dp(4));overlay.addView(v);return v;
    }
    private Button option(LinearLayout row,String title,Runnable run){
        Button b=new Button(context);b.setText(title);b.setAllCaps(false);b.setTextSize(15);
        b.setTextColor(Color.WHITE);b.setPadding(dp(11),0,dp(11),0);b.setFocusable(true);
        b.setBackground(shape(0xff244451,0));b.setOnFocusChangeListener((v,focus)->
            v.setBackground(shape(focus?0xff21625c:0xff244451,focus?0xffffdc65:0)));
        b.setOnClickListener(v->run.run());
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-2,dp(38));lp.rightMargin=dp(10);
        row.addView(b,lp);return b;
    }
    void showPlayers(List<Lineups.XI> xi){
        teams=xi;index=0;render();
    }
    private void render(){
        Lineups.XI team=teams==null||teams.isEmpty()?null:teams.get(index);
        other.setVisibility(teams!=null&&teams.size()>1?View.VISIBLE:View.GONE);
        boolean field=team!=null&&!team.rows.isEmpty();
        pitch.setVisibility(field?View.VISIBLE:View.GONE);
        names.setVisibility(!field&&team!=null?View.VISIBLE:View.GONE);
        if(team==null){
            lineup.setText("Startopstilling endnu ikke bekræftet af ESPN");
            return;
        }
        lineup.setText(team.team+"   ·   "+(field?team.formation+"   ·   ":"")+"Bekræftet startopstilling   ·   ESPN");
        if(field)pitch.bind(team);
        else{
            StringBuilder list=new StringBuilder();
            for(Lineups.Player p:team.players){
                if(list.length()>0)list.append("  ·  ");
                list.append(p.name);
            }
            names.setText(list.toString());
        }
    }
    void display(MatchPlan.Game g,List<Lineups.XI> xi,Runnable close,Runnable switchChannel){
        overlay=new LinearLayout(context){
            @Override public boolean dispatchKeyEvent(KeyEvent event){
                if(event.getKeyCode()==KeyEvent.KEYCODE_BACK){
                    if(event.getAction()==KeyEvent.ACTION_UP)close.run();return true;
                }
                return super.dispatchKeyEvent(event);
            }
        };
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setBackground(shape(0xfa0b2834,0xff37796e));
        overlay.setPadding(dp(17),dp(12),dp(17),dp(12));
        long mins=(g.start-System.currentTimeMillis()+59999)/60000;
        line("★  Mine hold   ·   "+MatchPlan.clock(g.start)+"   ·   Om "+Math.max(1,mins)+" min.",15,0xffa0efd1);
        line(g.title(),21,Color.WHITE).setTypeface(Typeface.DEFAULT_BOLD);
        String channel=g.channel();
        line(String.join("  ·  ",g.labels)+(g.uncertain?"  ·  Tjek TV-guide":"")+
            (channel.isEmpty()?"  ·  Ingen genvej på TV’et":""),14,0xffccdde2);
        lineup=line("",14,0xffa0efd1);
        pitch=new Pitch(context);
        int height=context.getResources().getDisplayMetrics().heightPixels;
        overlay.addView(pitch,new LinearLayout.LayoutParams(-1,Math.min(dp(316),Math.max(dp(206),height-dp(210)))));
        names=line("",15,Color.WHITE);names.setSingleLine(false);names.setMaxLines(8);
        LinearLayout row=new LinearLayout(context);row.setPadding(0,dp(7),0,0);overlay.addView(row);
        Button cancel=option(row,"Luk",close);
        if(!channel.isEmpty()){
            Button watch=option(row,"Åbn "+channel,()->{
                switchChannel.run();
                close.run();
            });
            cancel.setId(View.generateViewId());watch.setId(View.generateViewId());
            cancel.setNextFocusRightId(watch.getId());watch.setNextFocusLeftId(cancel.getId());
        }
        other=option(row,"Skift hold",()->{index=(index+1)%teams.size();render();});
        showPlayers(xi);
        WindowManager.LayoutParams params=new WindowManager.LayoutParams(
            Math.min(dp(490),context.getResources().getDisplayMetrics().widthPixels-dp(56)),-2,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        params.gravity=Gravity.TOP|Gravity.RIGHT;params.x=dp(24);params.y=dp(20);
        params.setTitle("Familie Kampstart");
        context.getSystemService(WindowManager.class).addView(overlay,params);
        cancel.requestFocus();

    }
    void remove(){
        if(overlay!=null&&overlay.isAttachedToWindow())context.getSystemService(WindowManager.class).removeViewImmediate(overlay);
    }
}
