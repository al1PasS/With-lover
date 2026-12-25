package cn.shiguang;

import java.util.Map;
import java.util.UUID;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc @Transactional
@EnabledIfEnvironmentVariable(named = "ACTIVITY_DB_TEST", matches = "true")
class GameIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    private static final String BASE = "/api/v1/games";
    private final org.springframework.test.web.servlet.request.RequestPostProcessor one = user("activity-one").roles("ADMIN");
    private final org.springframework.test.web.servlet.request.RequestPostProcessor two = user("activity-two").roles("MEMBER");

    @BeforeEach void seed() {
        db.update("""
            INSERT INTO accounts(id,username,password,nickname,role) VALUES
            (1,'activity-one','unused','一','ADMIN'),(2,'activity-two','unused','二','MEMBER')
            ON CONFLICT(id) DO NOTHING
            """);
    }

    @Test void sealedUntilReplyAndScoredOnce() throws Exception {
        String path = BASE + "/letters";
        String a = "{\"round\":1,\"choices\":\"0000011111\"}";
        String b = "{\"round\":1,\"choices\":\"1111100011\"}";
        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(one).contentType("application/json").content(a)).andExpect(status().isForbidden());
        mvc.perform(post(path).with(one).with(csrf()).contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post(path).with(one).with(csrf()).contentType("application/json").content(a))
            .andExpect(status().isOk()).andExpect(jsonPath("$.mailbox.status").value("sent"));
        var hidden = mvc.perform(get(BASE).with(two)).andExpect(status().isOk())
            .andExpect(header().string("Cache-Control","private, no-store"))
            .andExpect(jsonPath("$.mailbox.status").value("received"))
            .andExpect(jsonPath("$.mailbox.result").isEmpty()).andReturn().getResponse().getContentAsString();
        assertFalse(hidden.contains("0000011111"));
        mvc.perform(post(path).with(one).with(csrf()).contentType("application/json").content(b)).andExpect(status().isConflict());
        for (int i=0;i<2;i++) {
            mvc.perform(post(path).with(two).with(csrf()).contentType("application/json").content(b))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mailbox.round").value(2))
                .andExpect(jsonPath("$.mailbox.result.theirs").value("0000011111"))
                .andExpect(jsonPath("$.standings[?(@.game == 'letters')].best").value(org.hamcrest.Matchers.contains(100,60)));
        }
        assertEquals(2, db.queryForObject("SELECT count(*) FROM activity_events WHERE module = 'games'",Integer.class));
        assertEquals(2, db.queryForObject("SELECT count(*) FROM game_runs WHERE score IS NOT NULL", Integer.class));
    }

    @Test void standingsTrackBestAndLatestAcrossRoundsAndRenames() throws Exception {
        for (int round = 1; round <= 2; round++) {
            for (var player : new org.springframework.test.web.servlet.request.RequestPostProcessor[]{one,two}) {
                var letter = Map.of("round",round,"choices",round == 1 ? "0000000000" : "0000011111");
                mvc.perform(post(BASE + "/letters").with(player).with(csrf()).contentType("application/json")
                    .content(json.writeValueAsString(letter))).andExpect(status().isOk());
            }
        }
        db.update("UPDATE accounts SET nickname = '新昵称' WHERE id = 2");
        mvc.perform(get(BASE).with(one)).andExpect(status().isOk())
            .andExpect(jsonPath("$.mailbox.result.round").value(2))
            .andExpect(jsonPath("$.standings[?(@.game == 'letters')].best").value(org.hamcrest.Matchers.contains(100,100)))
            .andExpect(jsonPath("$.standings[?(@.game == 'letters')].last").value(org.hamcrest.Matchers.contains(0,0)))
            .andExpect(jsonPath("$.standings[?(@.name == '新昵称' && @.game == 'letters')].plays").value(org.hamcrest.Matchers.contains(2)));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM game_runs WHERE letter_round=1 AND moves<>''",Integer.class));
    }

    @Test void onlyOwnerCanPlayAndRetry() throws Exception {
        String path = BASE + "/duel/moves";
        var id = UUID.randomUUID();
        int[] moves = {0,0,1,1,2,2};
        for (int i=0;i<=6;i++) {
            int turn = Math.min(i,5);
            String body = json.writeValueAsString(Map.of("id", id,"turn",turn,"choice",moves[turn],"score",999));
            mvc.perform(post(path).with(one).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.deck").doesNotExist())
                .andExpect(jsonPath("$.faces.length()").value(turn+1));
            mvc.perform(post(path).with(two).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isConflict());
        }
        mvc.perform(get(BASE).with(one)).andExpect(status().isOk())
            .andExpect(jsonPath("$.standings[?(@.game == 'duel' && @.mine == true)].plays").value(org.hamcrest.Matchers.contains(1)));
        assertTrue(db.queryForObject("SELECT score FROM game_runs WHERE id=?",Integer.class,id) <= 120);
        assertEquals(1, db.queryForObject("SELECT count(*) FROM activity_events WHERE module = 'games'", Integer.class));
    }

    @Test void campSavesArePrivateBoundedAndRevisionChecked() throws Exception {
        String path = BASE + "/camp/checkpoint";
        String data = """
            {"revision":0,"state":{"version":1,"x":2340,"y":1730,"elapsed":11000,"health":85,
            "hunger":68,"wood":4,"stone":3,"food":2,"equipment":0,"lights":1,"harvested":[2,8],"defeated":[0]}}
            """;
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(one)).andExpect(status().isNoContent());
        mvc.perform(put(path).with(one).contentType("application/json").content(data)).andExpect(status().isForbidden());
        mvc.perform(put(path).with(one).with(csrf()).contentType("application/json").content(data.replace("2340","9999")))
            .andExpect(status().isBadRequest());
        mvc.perform(put(path).with(one).with(csrf()).contentType("application/json").content(data))
            .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(put(path).with(one).with(csrf()).contentType("application/json").content(data))
            .andExpect(status().isConflict());
        mvc.perform(get(path).with(two)).andExpect(status().isNoContent());
        mvc.perform(get(path).with(one)).andExpect(status().isOk())
            .andExpect(header().string("Cache-Control","private, no-store"))
            .andExpect(jsonPath("$.state.harvested[1]").value(8));
        String next = data.replace("revision\":0","revision\":1").replace("2340","2260");
        mvc.perform(put(path).with(one).with(csrf()).contentType("application/json").content(next))
            .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        mvc.perform(put(path).with(one).with(csrf()).contentType("application/json").content(next))
            .andExpect(status().isConflict());
        assertEquals(2, db.queryForObject("SELECT count(*) FROM activity_events WHERE target_id='camp-world'", Integer.class));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM game_runs WHERE game='camp'", Integer.class));
    }

    @Test void campResultAndActivityAreRecordedOnce() throws Exception {
        String path = BASE + "/camp/replay";
        String body = json.writeValueAsString(Map.of("id",new UUID(0,0x1234),"inputs","0248205810281008061823280078","score",0));
        for (int i=0;i<2;i++) {
            mvc.perform(post(path).with(one).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.score").value(120));
        }
        mvc.perform(get(BASE).with(two)).andExpect(status().isOk())
            .andExpect(jsonPath("$.standings[?(@.game == 'camp' && @.mine == false)].plays").value(org.hamcrest.Matchers.contains(1)));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM activity_events WHERE module='games'", Integer.class));
    }

    @Test void actionScoresAreReplayedOnceAndBoundToThePlayer() throws Exception {
        String path = BASE + "/snake/replay";
        var id = new UUID(0,0x1234);
        String body = json.writeValueAsString(Map.of("id",id,"inputs","0".repeat(10),"score",120));
        mvc.perform(post(path).with(one).contentType("application/json").content(body)).andExpect(status().isForbidden());
        mvc.perform(post(path).with(one).with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("id",id,"inputs","00")))).andExpect(status().isBadRequest());
        for (int i=0;i<2;i++) {
            mvc.perform(post(path).with(one).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.score").value(10));
        }
        mvc.perform(post(path).with(two).with(csrf()).contentType("application/json").content(body))
            .andExpect(status().isConflict());
        mvc.perform(get(BASE).with(two)).andExpect(status().isOk())
            .andExpect(jsonPath("$.standings[?(@.game == 'snake' && @.mine == false)].plays").value(org.hamcrest.Matchers.contains(1)));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM activity_events WHERE module='games'", Integer.class));
    }
}
