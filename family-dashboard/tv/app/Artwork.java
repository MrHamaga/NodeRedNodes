import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

// Generate the launcher assets during the build so no household photos are needed.
class Artwork {
    public static void main(String[] args) throws Exception {
        for (boolean banner : new boolean[]{true, false}) {
            int w = banner ? 640 : 360;
            BufferedImage image = new BufferedImage(w, 360, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = image.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setPaint(new GradientPaint(0, 0, new Color(0x0d4149), 0, 360, new Color(0x13606a)));
            g.fillRect(0, 0, w, 360);
            g.setColor(new Color(0x1d7476));
            g.fillOval(-120, 253, 650, 340);
            g.setColor(new Color(0x0b3840));
            g.fillOval(100, 276, 700, 245);
            if (banner) {
                g.setColor(new Color(0xfff8ea));
                g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 86));
                g.drawString("Familie", 235, 204);
                g.translate(45, 74);
                g.scale(.56, .56);
            }
            g.setColor(new Color(0xffca75));
            g.fillOval(172, 46, 124, 124);
            g.setColor(new Color(0xfff8ea));
            g.fillPolygon(new int[]{56,170,284,284,265,265,75,75,56},
                          new int[]{168,72,168,193,177,278,278,177,193}, 9);
            g.setColor(new Color(0x103d43));
            g.fillRect(146, 200, 48, 78);
            g.setColor(new Color(0xffca75));
            g.fillOval(170, 235, 10, 10);
            g.dispose();
            ImageIO.write(image, "png", new File(args[0], banner ? "banner.png" : "icon.png"));
        }
    }
}
