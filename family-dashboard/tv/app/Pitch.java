package org.noderednodes.familydashboard;

import android.content.Context;
import android.graphics.*;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;
import java.util.List;

/** A TV-sized tactical diagram. The keeper is always at the bottom. */
final class Pitch extends View {
    private static final float W=456,H=316;
    private final TextPaint paint=new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final Path shirt=new Path();
    private Lineups.XI side;

    Pitch(Context context){
        super(context);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setStrokeJoin(Paint.Join.ROUND);
        shirt.moveTo(-6,-14);shirt.quadTo(0,-7,6,-14);
        shirt.lineTo(12,-12);shirt.lineTo(18,-4);shirt.lineTo(12,1);
        shirt.lineTo(10,-2);shirt.lineTo(10,13);shirt.lineTo(-10,13);
        shirt.lineTo(-10,-2);shirt.lineTo(-12,1);shirt.lineTo(-18,-4);
        shirt.lineTo(-12,-12);shirt.close();
    }
    void bind(Lineups.XI xi){
        side=xi;
        StringBuilder names=new StringBuilder(xi.team);
        for(Lineups.Player p:xi.players)names.append(", ").append(p.shirt).append(" ").append(p.name);
        setContentDescription(names);
        invalidate();
    }
    private void fill(int color){paint.setStyle(Paint.Style.FILL);paint.setColor(color);}
    private void stroke(int color,float width){
        paint.setStyle(Paint.Style.STROKE);paint.setColor(color);paint.setStrokeWidth(width);
    }
    private void turf(Canvas c){
        Path boundary=new Path();
        boundary.addRoundRect(0,0,W,H,10,10,Path.Direction.CW);
        c.clipPath(boundary);
        c.drawColor(0xff13604a);
        fill(0xff196d51);
        for(int i=0;i<10;i+=2)c.drawRect(0,H*i/10,W,H*(i+1)/10,paint);
        stroke(0x88d7ffec,1.3f);
        c.drawRect(9,8,W-9,H-8,paint);
        c.drawLine(9,H/2,W-9,H/2,paint);
        c.drawCircle(W/2,H/2,31,paint);
        for(int i=0;i<2;i++){
            c.drawRect(134,8,W-134,54,paint);
            c.drawRect(183,8,W-183,25,paint);
            c.drawRect(201,3,W-201,8,paint);
            c.drawArc(201,18,255,70,22,136,false,paint);
            c.rotate(180,W/2,H/2);
        }
    }
    private void player(Canvas c,Lineups.Player p,float x,float y,float width,boolean keeper){
        c.save();c.translate(x,y-8);
        int color=keeper?0xffffce4d:side.color;
        fill(0x550a1b22);c.drawOval(-15,10,15,16,paint);
        fill(color);c.drawPath(shirt,paint);
        stroke(0xffe6f4f3,1.1f);c.drawPath(shirt,paint);
        fill(Color.luminance(color)>.31f?0xff0a2432:Color.WHITE);
        paint.setTextSize(p.shirt.length()>2?10:13);
        c.drawText(p.shirt,0,8,paint);
        paint.setTextSize(15);
        String label=p.name;
        if(paint.measureText(label)>width-12)label=label.replaceFirst("^\\S\\.\\s+","");
        if(paint.measureText(label)>width-12)paint.setTextSize(13);
        label=TextUtils.ellipsize(label,paint,width-12,TextUtils.TruncateAt.END).toString();
        float half=paint.measureText(label)/2+5;
        fill(0xed082531);c.drawRoundRect(-half,15,half,34,6,6,paint);
        fill(Color.WHITE);c.drawText(label,0,29,paint);
        c.restore();
    }
    @Override protected void onDraw(Canvas c){
        if(side==null)return;
        c.save();c.scale(getWidth()/W,getHeight()/H);
        turf(c);
        int lines=side.rows.size();
        for(int r=0;r<lines;r++){
            List<Lineups.Player> row=side.rows.get(r);
            float step=Math.min(145,(W-16)/row.size());
            float y=H-32-r*(H-60)/(lines-1);
            for(int i=0;i<row.size();i++){
                float x=W/2+(i-(row.size()-1)/2f)*step;
                player(c,row.get(i),x,y,step-2,r==0);
            }
        }
        c.restore();
    }
}
