"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CardBack, CardDefs, CardFront, Pig } from "@/components/art";
import { ProfileFields } from "@/components/ProfileForm";
import type { Suit } from "@/game/types";
import { getSocket, loadProfile, saveProfile, type Profile } from "@/lib/client";
import { sfx, unlockAudio } from "@/lib/sound";

// 背景をただよう装飾カード（SSR と一致させるため固定値）
const FLOATERS: { left: number; dur: number; delay: number; r0: number; r1: number; card?: { suit: Suit; rank: number }; scale: number }[] = [
  { left: 4, dur: 19, delay: -3, r0: -20, r1: 40, card: { suit: "H", rank: 1 }, scale: 1 },
  { left: 16, dur: 24, delay: -14, r0: 10, r1: -50, scale: 0.8 },
  { left: 28, dur: 21, delay: -8, r0: -40, r1: 20, card: { suit: "C", rank: 7 }, scale: 0.7 },
  { left: 71, dur: 22, delay: -1, r0: 30, r1: -30, card: { suit: "D", rank: 12 }, scale: 0.95 },
  { left: 83, dur: 18, delay: -11, r0: -15, r1: 60, scale: 0.75 },
  { left: 93, dur: 26, delay: -6, r0: 20, r1: -20, card: { suit: "S", rank: 13 }, scale: 0.85 },
  { left: 58, dur: 28, delay: -19, r0: -30, r1: 30, scale: 0.6 },
  { left: 42, dur: 30, delay: -24, r0: 15, r1: 75, card: { suit: "H", rank: 9 }, scale: 0.65 },
];

const TITLE = ["ぶ", "た", "の", "し", "っ", "ぽ"];

const STEPS = [
  { t: "しっぽからめくる", d: "うずまき状に並んだカードから1枚めくって、真ん中の場に出します。" },
  { t: "そろったらブヒッ！", d: "場のいちばん上と同じマーク（ローカルルールなら同じ数字も）だと、自分が出した1枚を残して場のカードを引き取り！" },
  { t: "少ない人の勝ち", d: "しっぽがなくなったら終了。引き取った枚数がいちばん少ない人が勝ちです。" },
];

export default function Home() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>({ name: "", avatar: "🐷" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // localStorage はクライアントでしか読めないので、マウント後に復元する
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProfile(loadProfile());
  }, []);

  const nameOk = profile.name.trim().length > 0;

  const create = () => {
    if (!nameOk) return setError("ニックネームを入れてね");
    unlockAudio();
    sfx.click();
    setBusy(true);
    saveProfile(profile);
    getSocket()
      .timeout(8000)
      .emit("room:create", profile, (err, res) => {
        if (err || !res.ok) {
          setBusy(false);
          setError(err ? "サーバーにつながりませんでした" : res.ok ? "" : res.error);
          return;
        }
        router.push(`/room/${res.roomId}`);
      });
  };

  const join = () => {
    const c = code.trim().toUpperCase();
    if (!nameOk) return setError("ニックネームを入れてね");
    if (c.length < 4) return setError("部屋コードを入れてね");
    unlockAudio();
    sfx.click();
    saveProfile(profile);
    router.push(`/room/${c}`);
  };

  return (
    <main className="landing">
      <CardDefs />
      <div className="float-cards" aria-hidden>
        {FLOATERS.map((f, i) => (
          <div
            key={i}
            className="float-card"
            style={
              {
                left: `${f.left}%`,
                animationDuration: `${f.dur}s`,
                animationDelay: `${f.delay}s`,
                width: 70 * f.scale,
                "--r0": `${f.r0}deg`,
                "--r1": `${f.r1}deg`,
              } as React.CSSProperties
            }
          >
            {f.card ? <CardFront suit={f.card.suit} rank={f.card.rank} /> : <CardBack />}
          </div>
        ))}
      </div>

      <div className="relative mx-auto flex max-w-5xl flex-col items-center px-5 pb-16 pt-10 sm:pt-16">
        <motion.div
          initial={{ y: -40, opacity: 0, rotate: -10 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 12 }}
        >
          <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
            <Pig size={130} />
          </motion.div>
        </motion.div>

        <h1 className="logo mt-2" aria-label="ぶたのしっぽ">
          {TITLE.map((ch, i) => (
            <motion.span
              key={i}
              className={`logo-char ${i === 2 ? "alt" : ""}`}
              initial={{ y: 60, opacity: 0, scale: 0.4 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              transition={{ delay: 0.15 + i * 0.07, type: "spring", stiffness: 380, damping: 14 }}
              whileHover={{ y: -10, rotate: i % 2 ? 8 : -8 }}
            >
              {ch}
            </motion.span>
          ))}
        </h1>
        <motion.p
          className="mt-4 text-center text-base font-extrabold sm:text-lg"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          めくって、そろえて、<span className="text-[var(--pink-l)]">ブヒッ！</span>
          <br />
          <span className="text-sm font-bold opacity-70">友だちとオンラインで遊べるトランプゲーム</span>
        </motion.p>

        <motion.section
          className="panel mt-8 w-full max-w-md p-6 sm:p-7"
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.45, type: "spring", stiffness: 160, damping: 18 }}
        >
          <ProfileFields
            profile={profile}
            onChange={(p) => {
              setProfile(p);
              setError("");
            }}
          />

          <button className="btn btn-lg btn-shine mt-6 w-full" onClick={create} disabled={busy}>
            {busy ? "部屋をつくっています…" : "🐷 部屋をつくる"}
          </button>

          <div className="divider my-5">または 部屋コードで参加</div>

          <div className="flex gap-2">
            <input
              className="input text-center font-display tracking-[0.3em] uppercase"
              placeholder="ABCDE"
              maxLength={5}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase());
                setError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && join()}
            />
            <button className="btn btn-mint" onClick={join}>
              参加
            </button>
          </div>

          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-3 text-center text-sm font-extrabold text-[var(--pink-d)]"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.section>

        <section className="mt-14 w-full">
          <h2 className="font-display mb-5 text-center text-2xl">あそびかた</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <motion.div
                key={i}
                className="howto-card"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.12 }}
              >
                <div className="flex items-center gap-3">
                  <span className="howto-num">{i + 1}</span>
                  <h3 className="text-lg font-black">{s.t}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed font-bold opacity-80">{s.d}</p>
              </motion.div>
            ))}
          </div>
          <p className="mt-6 text-center text-xs font-bold opacity-60">
            引き取ったカードは裏向きの手札に。手札があるうちは、しっぽではなく手札から必ず出します。中身は自分にも見えず、番が来るたびにシャッフル！
          </p>
        </section>
      </div>
    </main>
  );
}
