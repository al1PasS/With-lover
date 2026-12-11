import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ArrowRight,
  EnvelopeSimple,
  Heart,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CastleScene from "./CastleScene";

const shanghaiMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
});

export function isChristmasSeason(date = new Date()) {
  return shanghaiMonth.format(date) === "12";
}

export function ChristmasInvite() {
  return (
    <Link className="christmas-invite" to="/christmas">
      <span className="christmas-invite-stamp" aria-hidden="true">
        <EnvelopeSimple weight="duotone" />
      </span>
      <span className="christmas-invite-copy">
        <span className="christmas-kicker">圣诞专题 · 12 月限定</span>
        <strong>冬日来信</strong>
        <span>一起看灯，拆开一封圣诞信。</span>
      </span>
      <span className="christmas-invite-action">
        <span>打开专题</span>
        <ArrowRight aria-hidden="true" />
      </span>
    </Link>
  );
}

export function ChristmasPage() {
  const [lit, setLit] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <div className="christmas-page">
      <Link className="christmas-back subtle-link" to="/">
        <ArrowLeft aria-hidden="true" /> 回到首页
      </Link>
      <section
        className={`christmas-stage${lit ? " is-lit" : ""}`}
        aria-labelledby="christmas-title"
      >
        <CastleScene christmas motionScope="雪夜" />
        <div className="christmas-stage-copy">
          <span className="christmas-kicker">拾光 · 圣诞特辑</span>
          <h1 id="christmas-title">
            冬日<span>来信</span>
          </h1>
          <p>
            灯亮起来了，街上都是回家的人。
            <br />
            在这个冬天，最想一起看灯的人是你。
          </p>
          <div className="christmas-stage-actions">
            <Dialog.Root>
              <Dialog.Trigger className="christmas-primary">
                <EnvelopeSimple aria-hidden="true" /> 拆开来信
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="overlay christmas-letter-overlay" />
                <Dialog.Content className="modal christmas-letter">
                  <Dialog.Close className="close" aria-label="合上来信">
                    <X />
                  </Dialog.Close>
                  <span className="christmas-kicker">雪夜寄出</span>
                  <Dialog.Title>给一起看灯的你</Dialog.Title>
                  <Dialog.Description asChild>
                    <div>
                      <p>
                        有些路已经走过很多遍，可还是想在路灯亮起来的时候，和你再走一遍。
                      </p>
                      <p>
                        今年圣诞，愿我们手里有热的，身边有彼此。等街上的灯一盏盏亮起来，就牵手慢慢往家走。
                      </p>
                      <p>
                        圣诞快乐。
                        <Heart weight="fill" size={14} aria-hidden="true" />
                      </p>
                    </div>
                  </Dialog.Description>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <button
              className="christmas-light"
              aria-pressed={lit}
              onClick={() => setLit((value) => !value)}
            >
              <Sparkle weight={lit ? "fill" : "regular"} aria-hidden="true" />{" "}
              点亮圣诞树
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
