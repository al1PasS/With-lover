package cn.shiguang;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc @Transactional
@EnabledIfEnvironmentVariable(named="ACTIVITY_DB_TEST", matches="true")
class ChallengeIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    private static final String BASE = "/api/v1/games";
    private final RequestPostProcessor host = user("activity-one").roles("ADMIN");
    private final RequestPostProcessor player = user("activity-two").roles("MEMBER");
    private final UUID id = UUID.randomUUID();

    @BeforeEach void seed() {
        db.update("""
            INSERT INTO accounts(id,username,password,nickname,role) VALUES
            (1,'activity-one','unused','一','ADMIN'),(2,'activity-two','unused','二','MEMBER')
            ON CONFLICT(id) DO NOTHING
            """);
    }

    private static String wav(int seconds) {
        int size = seconds * 32000;
        var b = ByteBuffer.allocate(size+44).order(ByteOrder.LITTLE_ENDIAN);
        b.put("RIFF".getBytes()).putInt(size+36).put("WAVEfmt ".getBytes()).putInt(16)
            .putShort((short)1).putShort((short)1).putInt(16000).putInt(32000).putShort((short)2)
            .putShort((short)16).put("data".getBytes()).putInt(size).putShort((short)100);
        return Base64.getEncoder().encodeToString(b.array());
    }

    private ResultActions send(String game, String answer, String media, UUID token, RequestPostProcessor author) throws Exception {
        var body = Map.of("id",token,"answer",answer,"media",media,"hint",game.equals("hum")?"合成提示":"");
        return mvc.perform(post(BASE+"/"+game+"/challenges").with(author).with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(body)));
    }

    private ResultActions guess(String game, String text, int turn, RequestPostProcessor who) throws Exception {
        return mvc.perform(post(BASE+"/"+game+"/guesses").with(who).with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("id",id,"turn",turn,"text",text,"score",999))));
    }

    @Test void authAndValidation() throws Exception {
        String path=BASE+"/hum/challenges";
        mvc.perform(get(path+"/"+id)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(host).contentType("application/json").content("{}")).andExpect(status().isForbidden());
        mvc.perform(delete(path+"/"+id).with(host)).andExpect(status().isForbidden());
        send("hum","测试",wav(11),id,host).andExpect(status().isBadRequest());
        send("hum","测试","AA==",id,host).andExpect(status().isBadRequest());
        send("draw","台灯",wav(2),id,host).andExpect(status().isBadRequest());
        send("draw","电影情节",wav(2),id,host).andExpect(status().isBadRequest());
        assertEquals(0,db.queryForObject("SELECT count(*) FROM game_challenges",Integer.class));
    }

    @Test void songIsHiddenLimitedAndRetriedExactlyOnce() throws Exception {
        String path=BASE+"/hum/challenges/"+id;
        String audio=wav(10);
        send("hum","云 ABC",audio,id,host).andExpect(status().isOk());
        send("hum","云 ABC",audio,id,host).andExpect(status().isOk());
        send("hum","其他",audio,UUID.randomUUID(),host).andExpect(status().isConflict());
        mvc.perform(get(BASE).with(player)).andExpect(jsonPath("$.challenges[0].answer").isEmpty())
            .andExpect(jsonPath("$.challenges[0].hint").value("")).andExpect(jsonPath("$.challenges[0].media").doesNotExist());
        mvc.perform(get(path).with(player)).andExpect(status().isOk())
            .andExpect(header().string("Cache-Control","private, no-store")).andExpect(jsonPath("$.media").value(audio));
        guess("hum","云ABC",0,host).andExpect(status().isForbidden());
        guess("hum","错过",1,player).andExpect(status().isConflict());
        guess("hum","错过",0,player).andExpect(jsonPath("$.challenges[0].hint").value("合成提示"));
        guess("hum","错 过",1,player).andExpect(status().isBadRequest());
        for(int i=0;i<2;i++)guess("hum","《云ａBc》",1,player)
            .andExpect(jsonPath("$.challenges[0].score").value(70))
            .andExpect(jsonPath("$.standings[?(@.game=='hum' && @.mine==true)].plays").value(org.hamcrest.Matchers.contains(1)));
        mvc.perform(get(path).with(host)).andExpect(status().isNotFound());
        assertNull(db.queryForObject("SELECT media FROM game_challenges WHERE id=?",byte[].class,id));
        assertEquals(2,db.queryForObject("SELECT count(*) FROM activity_events WHERE module='games'",Integer.class));
    }

    @Test void twoDrawingsAreIndependentAndOneCanBeWithdrawn() throws Exception {
        var image = new BufferedImage(720,480,BufferedImage.TYPE_INT_RGB);
        var out = new ByteArrayOutputStream();
        ImageIO.write(image,"png",out);
        String png = Base64.getEncoder().encodeToString(out.toByteArray());
        send("draw","台灯",png,id,host).andExpect(status().isOk());
        var otherId=UUID.randomUUID();
        send("draw","口罩",png,otherId,player).andExpect(status().isOk());
        String path=BASE+"/draw/challenges/"+otherId;
        mvc.perform(delete(path).with(host).with(csrf())).andExpect(status().isConflict());
        mvc.perform(delete(path).with(player).with(csrf())).andExpect(status().isOk());
        mvc.perform(get(path).with(player)).andExpect(status().isNotFound());
        var data=json.readTree(mvc.perform(get(BASE).with(player)).andReturn().getResponse().getContentAsByteArray());
        assertTrue(data.at("/challenges/0/answer").isNull());
        assertEquals(4,data.at("/challenges/0/options").size());
        guess("draw","题库外",0,player).andExpect(status().isBadRequest());
        int turn=0;
        for(JsonNode value:data.at("/challenges/0/options")){
            if(value.asText().equals("台灯"))continue;
            guess("draw",value.asText(),turn++,player).andExpect(status().isOk());
            if(turn==2)break;
        }
        guess("draw","台灯",2,player).andExpect(status().isConflict());
        assertEquals(0,db.queryForObject("SELECT score FROM game_runs WHERE game='draw'",Integer.class));
        assertEquals(1,db.queryForObject("SELECT count(*) FROM game_runs WHERE player=2",Integer.class));
    }
}
