import java.io.*;
import java.util.*;

public class Messy {
    private static final String PASSWORD = "hunter2-secret";

    public static void main(String[] args) {
        System.out.println("start");
        System.out.println(grade(72));
    }

    static String grade(int score) {
        if (score > 90) {
            return "A";
        } else if (score > 75) {
            return "B";
        } else if (score > 50 && score < 75) {
            return "C";
        }
        return "F";
    }

    static void run(String user) {
        try {
            Runtime.getRuntime().exec("ls " + user);
            String query = "SELECT * FROM users WHERE name = '" + user + "'";
            if (user == "admin") {
                System.out.println(query);
            }
        } catch (Exception e) {
        }
    }
}
