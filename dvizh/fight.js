const W = 360, H = 640, SPAWN_Y = 190, HIT_Y = 540, LANE_X = [95, 265];
const LANE_COLOR = [0xff4fb8, 0x4aa3ff];
const GRADE_TEXT = { perfect: 'ЧЁТКО', good: 'НОРМ', ok: 'ЕЛЕ-ЕЛЕ', wild: 'ПО ВОЗДУХУ', miss: 'МИМО' };
const GRADE_COLOR = { perfect: '#39d353', good: '#ffd23f', ok: '#ffa04a', wild: '#9a9aa6', miss: '#ff4a4a' };
const COUNTDOWN = 3000;
const FONT = 'Monocraft, monospace';
const LANE_KEYS = { ArrowLeft: 0, KeyA: 0, KeyF: 0, ArrowRight: 1, KeyD: 1, KeyJ: 1 };

export function runFight({ R, Phaser, mount, fight, iconFrame, iconsUrl, sfx = () => {} }) {
  return new Promise((resolve) => {
    const list = R.beats(fight.seed, fight.diff);
    const judge = R.createJudge(list);
    const mult = R.atkMult(fight.atk || 0);
    const endAt = list[list.length - 1].t + R.FIGHT.window + 350;
    const taps = [];
    let t0 = Infinity, lastT = 0, done = false, scene = null, game = null;

    const clockOf = (stamp) => {
      const now = performance.now();
      const at = stamp > 0 && stamp <= now + 50 && now - stamp < 250 ? stamp : now;
      return Math.round(at - t0);
    };

    const press = (lane, stamp) => {
      if (done || !scene || taps.length >= R.FIGHT.maxTaps) return;
      const raw = clockOf(stamp);
      if (raw < 0 || raw > R.FIGHT.ms + 1000) return;
      const t = Math.max(lastT, raw);
      lastT = t;
      taps.push([t, lane]);
      scene.onTap(lane, judge.tap(t, lane));
    };

    const onPointer = (e) => {
      e.preventDefault();
      const rect = mount.getBoundingClientRect();
      press(e.clientX < rect.left + rect.width / 2 ? 0 : 1, e.timeStamp);
    };
    const onKey = (e) => {
      if (e.repeat || !(e.code in LANE_KEYS)) return;
      e.preventDefault();
      press(LANE_KEYS[e.code], e.timeStamp);
    };

    const finish = () => {
      if (done) return;
      done = true;
      const result = judge.result();
      mount.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
      scene.showEnd(result);
      setTimeout(() => {
        game.destroy(true);
        resolve({ taps, result });
      }, 900);
    };

    class Fight extends Phaser.Scene {
      preload() {
        this.load.spritesheet('icons', iconsUrl, { frameWidth: 16, frameHeight: 16 });
      }

      create() {
        scene = this;
        const g = this.add.graphics();
        g.fillStyle(0x1d1d22).fillRect(0, SPAWN_Y - 30, W, H);
        g.lineStyle(3, 0x000000);
        g.lineBetween(W / 2, SPAWN_Y - 30, W / 2, H);
        g.lineStyle(2, 0x34343c);
        for (const x of LANE_X) g.lineBetween(x, SPAWN_Y - 20, x, HIT_Y - 40);

        this.add.text(W / 2, 16, fight.name, { fontFamily: FONT, fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5, 0);
        if (iconFrame >= 0) this.add.image(W / 2, 82, 'icons', iconFrame).setScale(4);
        this.barBack = this.add.rectangle(W / 2, 138, 300, 16, 0x000000).setStrokeStyle(3, 0x000000);
        this.bar = this.add.rectangle(W / 2 - 148, 138, 0, 12, fight.hp ? 0xff4a4a : 0xffd23f).setOrigin(0, 0.5);
        this.dmgText = this.add.text(W / 2, 152, '', { fontFamily: FONT, fontSize: '13px', color: '#c9c9d1' }).setOrigin(0.5, 0);

        this.pads = LANE_X.map((x, lane) => {
          const pad = this.add.rectangle(x, HIT_Y, 150, 64, 0x000000, 0.35).setStrokeStyle(3, LANE_COLOR[lane]);
          this.add.text(x, HIT_Y + 44, lane ? 'ПРАВОЙ' : 'ЛЕВОЙ', { fontFamily: FONT, fontSize: '14px', color: '#8b8b96' }).setOrigin(0.5, 0);
          return pad;
        });

        this.fists = list.map((b) => {
          const c = this.add.container(LANE_X[b.lane], -100);
          c.add(this.add.rectangle(0, 0, 64, 46, LANE_COLOR[b.lane]).setStrokeStyle(3, 0x000000));
          for (let k = 0; k < 4; k++) c.add(this.add.rectangle(-22 + k * 15, -17, 11, 10, 0xffffff, 0.55));
          c.setVisible(false);
          return c;
        });

        this.comboText = this.add.text(W / 2, HIT_Y - 92, '', { fontFamily: FONT, fontSize: '20px', color: '#ffd23f', fontStyle: 'bold' }).setOrigin(0.5);
        this.big = this.add.text(W / 2, H / 2 - 20, '3', { fontFamily: FONT, fontSize: '64px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 8 }).setOrigin(0.5);

        t0 = performance.now() + COUNTDOWN;
        mount.addEventListener('pointerdown', onPointer);
        window.addEventListener('keydown', onKey);
      }

      update() {
        if (done) return;
        const now = performance.now() - t0;
        if (now < 0) {
          this.big.setText(String(Math.ceil(-now / 1000)));
          return;
        }
        if (this.big.visible) {
          this.big.setText('МАХАЧ!');
          if (now > 450) this.big.setVisible(false);
        }
        for (const j of judge.expire(now)) this.onMiss(j);
        list.forEach((b, j) => {
          const fist = this.fists[j];
          if (!fist.active) return;
          const ahead = b.t - now;
          if (ahead > R.FIGHT.fall) return;
          fist.setVisible(true);
          fist.y = HIT_Y - (ahead / R.FIGHT.fall) * (HIT_Y - SPAWN_Y);
          if (fist.y > H + 40) fist.destroy();
        });
        if (now > endAt) finish();
      }

      setDamage(skill) {
        const damage = Math.round(skill * mult);
        const k = fight.hp ? Math.min(1, damage / fight.hp) : Math.min(1, damage / 600);
        this.bar.width = 296 * k;
        this.dmgText.setText(fight.hp ? `урон ${damage} / нужно ${fight.hp}` : `урон ${damage}`);
        if (fight.hp && damage >= fight.hp && !this.broke) {
          this.broke = true;
          this.bar.fillColor = 0x39d353;
          this.cameras.main.flash(180, 57, 211, 83);
        }
      }

      popup(lane, text, color) {
        const t = this.add.text(LANE_X[lane], HIT_Y - 58, text, { fontFamily: FONT, fontSize: '16px', color, fontStyle: 'bold', stroke: '#000000', strokeThickness: 5 }).setOrigin(0.5);
        this.tweens.add({ targets: t, y: t.y - 46, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
      }

      onTap(lane, hit) {
        const pad = this.pads[lane];
        pad.fillColor = LANE_COLOR[lane];
        pad.fillAlpha = 0.5;
        this.time.delayedCall(70, () => { pad.fillColor = 0x000000; pad.fillAlpha = 0.35; });
        for (const j of hit.missed) this.onMiss(j);
        this.popup(lane, GRADE_TEXT[hit.grade], GRADE_COLOR[hit.grade]);
        this.setDamage(judge.live());
        if (hit.grade === 'wild') {
          this.comboText.setText('');
          return;
        }
        const fist = this.fists[hit.beat];
        if (fist.active) {
          this.tweens.add({ targets: fist, scale: 1.5, alpha: 0, duration: 160, onComplete: () => fist.destroy() });
        }
        this.comboText.setText(hit.combo >= 3 ? `КОМБО ×${hit.combo}` : '');
        if (hit.grade === 'perfect') this.cameras.main.shake(70, 0.006);
        sfx('hit');
        if (hit.combo && hit.combo % 5 === 0) sfx(`combo${Math.min(20, hit.combo)}`);
      }

      onMiss(j) {
        this.popup(list[j].lane, GRADE_TEXT.miss, GRADE_COLOR.miss);
        this.comboText.setText('');
        this.cameras.main.flash(120, 120, 20, 20);
      }

      showEnd(result) {
        this.big.setVisible(true).setText('ВСЁ').setFontSize(56);
        this.setDamage(result.skill);
      }
    }

    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: mount,
      backgroundColor: '#151518',
      banner: false,
      pixelArt: true,
      audio: { noAudio: true },
      input: { keyboard: false, gamepad: false },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: W, height: H },
      scene: Fight,
    });
  });
}
