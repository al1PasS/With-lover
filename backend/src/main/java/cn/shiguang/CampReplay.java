package cn.shiguang;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

// See frontend/src/games/camp.ts. Three actions and one night per day.
final class CampReplay {
    private int wood = 1, food = 2, stone, hp = 5, nights;
    private boolean axe, net, stove, beacon;

    static int score(UUID id, String inputs) {
        if (inputs.length() > 28) throw invalid();
        return new CampReplay().play((int) id.getLeastSignificantBits() & 65535, inputs);
    }

    private int play(int seed, String inputs) {
        // Sunny, rain, wind, sunny, frost. Randomize order without changing the mix.
        int[] cycle = {0, 1, 3, 0, 2};
        int stride = (seed & 8) == 0 ? 1 : 4;
        for (int i = 0; i < inputs.length(); i++) {
            int weather = nights == 0 ? 0 : nights == 6 ? 4 : cycle[(seed + stride * (nights - 1)) % 5];
            char action = inputs.charAt(i);
            if ((i % 4 == 3) != (action == '8')) throw invalid();
            switch (action) {
                case '0' -> wood += (weather == 3 ? 1 : 2) + (axe ? 2 : 0);
                case '1' -> food += (weather == 1 ? 3 : weather == 2 ? 1 : 2) + (net ? 2 : 0);
                case '2' -> stone += 2;
                case '3' -> {
                    if (hp == 5 || wood < 1 || food < 1) throw invalid();
                    wood--;
                    food--;
                    hp = Math.min(5, hp + 2);
                }
                case '4' -> axe = build(axe, 1, 2);
                case '5' -> net = build(net, 2, 1);
                case '6' -> stove = build(stove, 3, 3);
                case '7' -> beacon = build(beacon, 5, 4);
                case '8' -> {
                    wood -= (weather == 4 ? 4 : weather == 0 ? 2 : 3) - (stove ? 1 : 0);
                    food -= weather == 2 || weather == 4 ? 3 : 2;
                    hp += Math.min(0, wood) + Math.min(0, food);
                    wood = Math.max(0, wood);
                    food = Math.max(0, food);
                    if (hp > 0) nights++;
                    if (hp <= 0 || nights == 7) {
                        if (i != inputs.length() - 1) throw invalid();
                        int tools = (axe ? 5 : 0) + (net ? 5 : 0) + (stove ? 5 : 0);
                        return 10 * nights + tools + (nights == 7 ? hp * 3 + (beacon ? 20 : 0) : 0);
                    }
                }
                default -> throw invalid();
            }
        }
        throw invalid();
    }

    private boolean build(boolean built, int logs, int rocks) {
        if (built || wood < logs || stone < rocks) throw invalid();
        wood -= logs;
        stone -= rocks;
        return true;
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "营地操作无效或对局未结束");
    }
}
