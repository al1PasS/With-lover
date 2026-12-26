package cn.shiguang;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import org.springframework.util.DigestUtils;
import org.springframework.web.context.request.WebRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.time.Instant;
import java.util.Set;
import java.util.Base64;

@RestController @RequestMapping("/api/v1")
class SiteSettingController {
 private static final Set<String> KEYS=Set.of("cover","messages","wishes","garden","gacha");
 private static final String CAPTION = "coverCaption";
 private final SiteSettingRepository repo;
 private final PrivacyService privacy;
 private final ActivityService activity;
 private final PostSettings posts;
 private final AccountRepository accounts;
 private final CoverHistory covers;
 SiteSettingController(SiteSettingRepository repo,PrivacyService privacy,ActivityService activity,PostSettings posts,AccountRepository accounts,CoverHistory covers){this.repo=repo;this.privacy=privacy;this.activity=activity;this.posts=posts;this.accounts=accounts;this.covers=covers;}
 record Value(@NotNull @Size(max=50_000_000) String value,String revision){Value(String value){this(value,null);}}
 private void valid(String key){if(!KEYS.contains(key))throw new ResponseStatusException(HttpStatus.NOT_FOUND);}
 @GetMapping("/public/settings/cover") Value publicCover(){privacy.requirePublic("home");return new Value(repo.findById("cover").map(x->x.value).orElse(""));}
 @GetMapping("/public/media/cover") ResponseEntity<byte[]> publicCoverImage(WebRequest request){
  // Check visibility before conditional requests, including cached responses.
  privacy.requirePublic("home");return coverImage(request);
 }
 @GetMapping("/media/cover") ResponseEntity<byte[]> coverImage(WebRequest request){
  return coverResponse(repo.findById("cover").map(x->x.value).orElse(""), request, "private, no-cache");
 }
 record Caption(@NotNull @Size(max=20) @Pattern(regexp="[^\\p{Cc}\\p{Zl}\\p{Zp}]*") String text) {}

 @GetMapping("/public/settings/cover/caption") Caption publicCaption(){
  privacy.requirePublic("home");
  return caption();
 }
 @GetMapping("/settings/cover/caption") Caption caption(){
  return new Caption(repo.findById(CAPTION).map(item -> item.value).orElse(""));
 }
 @Transactional
 @PutMapping("/settings/cover/caption") Caption updateCaption(@Valid @RequestBody Caption input, Principal principal){
  covers.lock();
  var item = repo.findById(CAPTION).orElseGet(() -> new SiteSetting(CAPTION, "", principal.getName()));
  String text = input.text().strip();
  if (!item.value.equals(text)) {
   item.value = text;
   item.updatedAt = Instant.now();
   item.updatedBy = principal.getName();
   repo.save(item);
   activity.record("cover", CAPTION, "updated", "首页封面", "修改了首页封面文字", "/");
  }
  return new Caption(text);
 }
 @GetMapping("/settings/cover/history") ResponseEntity<CoverHistory.Page> coverHistory(@RequestParam(required=false) Long before){
  return ResponseEntity.ok().header("Cache-Control","private, no-store").body(covers.list(before));
 }
 @Transactional
 @DeleteMapping("/settings/cover/history/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
 void deleteHistoricalCover(@PathVariable long id){
  covers.delete(id);
  activity.record("cover", "history-" + id, "deleted", "历史封面", "删除了一张历史封面", "/");
 }
 @GetMapping("/media/cover/history/{id}") ResponseEntity<byte[]> historicalCover(@PathVariable long id){
  return coverResponse(covers.image(id), null, "private, no-store");
 }
 private ResponseEntity<byte[]> coverResponse(String raw,WebRequest request,String cacheControl){
  if(raw.isBlank())return ResponseEntity.status(302).header("Location","/images/cover.webp").header("Cache-Control",cacheControl).build();
  try {
   String data=new ObjectMapper().readValue(raw,String.class);
   int comma=data.indexOf(',');
   String header=comma<0?"":data.substring(0,comma);
   if(!Set.of("data:image/webp;base64","data:image/jpeg;base64","data:image/png;base64","data:image/gif;base64").contains(header))
    throw new IllegalArgumentException("Unsupported cover format");
   var response=ResponseEntity.ok().header("Cache-Control",cacheControl);
   if(request!=null){
    String etag="\""+DigestUtils.md5DigestAsHex(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8))+"\"";
    if(request.checkNotModified(etag))return ResponseEntity.status(304).header("ETag",etag).header("Cache-Control",cacheControl).build();
    response.eTag(etag);
   }
   byte[] bytes=Base64.getDecoder().decode(data.substring(comma+1));
   return response.contentType(MediaType.parseMediaType(header.substring(5,header.indexOf(';')))).body(bytes);
  } catch(Exception e){throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,"封面图片格式无效",e);}
 }
 @GetMapping("/settings/{key}") Value get(@PathVariable String key){
  valid(key);
  var item=repo.findById(key);
  String value=item.map(x->x.value).orElse("");
  if(!PostSettings.handles(key))return new Value(value);
  return new Value(posts.read(key,value).toString(),item.map(x->x.updatedAt.toString()).orElse(""));
 }
 @Transactional
 @PutMapping("/settings/{key}") Value put(@PathVariable String key,@Valid @RequestBody Value input,Principal principal){
  valid(key);
  boolean post=PostSettings.handles(key);
  boolean cover=key.equals("cover");
  if(cover)covers.lock();
  if(post)posts.lock(key);
  var existing=repo.findById(key);
  String revision=existing.map(x->x.updatedAt.toString()).orElse("");
  if(post&&input.revision()!=null&&!revision.equals(input.revision()))
   throw new ResponseStatusException(HttpStatus.CONFLICT,"内容刚被更新，已为你重新载入，请再试一次");
  SiteSetting item=existing.orElseGet(()->new SiteSetting(key,"",principal.getName()));
  String value=input.value(), before=item.value;
  if(post){
   short actor=accounts.findByUsername(principal.getName()).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED)).id;
   var previous=posts.read(key,before);
   value=posts.update(key,previous,value,actor).toString();
   before=previous.toString();
  }
  if(cover&&before.equals(value))return new Value(value);
  Instant updatedAt=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
  if(cover)covers.archive(before,updatedAt);
  activity.settings(key,before,value);
  item.value=value;item.updatedAt=updatedAt;item.updatedBy=principal.getName();repo.save(item);
  return new Value(value,post?item.updatedAt.toString():null);
 }
}
