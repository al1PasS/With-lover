package cn.shiguang;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

// Match the fixed-step simulation in frontend/src/games/action.ts using integer coordinates.
final class ActionReplay {
    private int seed;

    private ActionReplay(UUID id) {
        seed = (int) id.getLeastSignificantBits() & 65535;
    }

    private int random(int size) {
        seed = (seed * 25173 + 13849) & 65535;
        return seed % size;
    }

    static int score(String game, UUID id, String inputs) {
        var replay = new ActionReplay(id);
        return switch (game) {
            case "snake" -> replay.snake(inputs);
            case "space" -> replay.space(inputs);
            case "camp" -> CampReplay.score(id, inputs);
            default -> throw invalid();
        };
    }

    private int snake(String inputs) {
        var body = new ArrayList<>(List.of(110, 109, 108));
        int direction = 0, fruit = 114, score = 0;
        int[] delta = {1, 15, -1, -15};
        for (int i = 0; i < inputs.length(); i++) {
            int move = inputs.charAt(i) - '0';
            if (move < 0 || move > 3 || Math.abs(move - direction) == 2) throw invalid();
            direction = move;
            int head = body.getFirst(), next = head + delta[move];
            if (next != fruit) body.removeLast();
            if (next < 0 || next >= 225 || Math.abs(head % 15 - next % 15) > 1 || body.contains(next)) {
                return finish(inputs, i, score);
            }
            body.addFirst(next);
            if (next == fruit) {
                score += 10;
                do fruit = random(225); while (body.contains(fruit));
            }
            if (score == 120 || i == 599) return finish(inputs, i, score);
        }
        throw invalid();
    }

    private static final class ObjectInFlight {
        final int x, speed;
        int y;
        ObjectInFlight(int x, int y, int speed) {
            this.x = x;
            this.y = y;
            this.speed = speed;
        }
    }

    private int space(String inputs) {
        int ship = 180, spawnAt = 0, spawned = 0, lives = 3, score = 0;
        var rocks = new ArrayList<ObjectInFlight>();
        var shots = new ArrayList<ObjectInFlight>();
        for (int tick = 0; tick < inputs.length(); tick++) {
            int move = inputs.charAt(tick) - '0';
            if (move < 0 || move > 2) throw invalid();
            ship = Math.clamp(ship + (move == 1 ? -8 : move == 2 ? 8 : 0), 20, 340);
            if (tick == spawnAt && spawned < 30) {
                int wave = spawned / 10;
                rocks.add(new ObjectInFlight(spawned == 0 ? 180 : 20 + random(321), 12, 3 + wave));
                spawnAt += 36 - wave * 6;
                spawned++;
            }
            if (tick % 6 == 0) shots.add(new ObjectInFlight(ship, 300, -12));
            shots.forEach(shot -> shot.y += shot.speed);
            var it = rocks.iterator();
            while (it.hasNext()) {
                var rock = it.next();
                rock.y += rock.speed;
                var hit = shots.stream().filter(s -> Math.abs(s.x - rock.x) <= 16 && Math.abs(s.y - rock.y) <= 19)
                    .findFirst();
                if (hit.isPresent()) {
                    shots.remove(hit.get());
                    score += 4;
                    it.remove();
                } else if (rock.y >= 320) {
                    lives--;
                    it.remove();
                }
            }
            shots.removeIf(shot -> shot.y < 0);
            if (lives <= 0 || (spawned == 30 && rocks.isEmpty())) return finish(inputs, tick, score);
        }
        throw invalid();
    }

    private static int finish(String inputs, int index, int score) {
        if (index != inputs.length() - 1) throw invalid();
        return score;
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "这一局的操作记录不完整或无效");
    }
}
