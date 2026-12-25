import { config } from "../../config";

type Point = { x: number; y: number };

const sparkTexture = "cardGameMotivationSpark";
const effectDepth = config.DEPTH.CARD + 2;

export function animateMotivation(
  scene: Phaser.Scene,
  source: Point,
  getTarget: () => Point | undefined,
  amount: number,
) {
  const target = getTarget();
  if (!target) return;

  if (!scene.textures.exists(sparkTexture)) {
    const spark = scene.make.graphics({ x: 0, y: 0 }, false);
    spark.fillStyle(0xd78c1d, 0.18).fillCircle(16, 16, 16);
    spark.fillStyle(0xffbf43, 0.38).fillCircle(16, 16, 11);
    spark.fillStyle(0xffdf83, 0.8).fillCircle(16, 16, 7);
    spark.fillStyle(0xfff8d7).fillCircle(16, 16, 4);
    spark.generateTexture(sparkTexture, 32, 32);
    spark.destroy();
  }

  const light = scene.add.image(source.x, source.y, sparkTexture).setDepth(effectDepth + 1);
  const trail = scene.add.particles(0, 0, sparkTexture, {
    frequency: 14,
    quantity: 2,
    lifespan: { min: 130, max: 300 },
    speed: { min: 10, max: 45 },
    scale: { start: 0.55, end: 0.08 },
    alpha: { start: 0.9, end: 0 },
  }).setDepth(effectDepth);
  trail.startFollow(light);

  const control = {
    x: (source.x + target.x) / 2 + (Math.abs(source.x - target.x) < 70 ? 105 : 0),
    y: Math.min(source.y, target.y) - 105,
  };
  const progress = { t: 0 };
  const releaseTrail = () => {
    light.destroy();
    trail.stopFollow();
    trail.once("complete", () => trail.destroy());
    trail.stop();
  };

  scene.tweens.add({
    targets: progress,
    t: 1,
    duration: 440,
    ease: "Sine.easeInOut",
    onUpdate: (tween) => {
      const destination = getTarget();
      if (!destination) {
        tween.stop();
        return;
      }

      const t = progress.t;
      light.setPosition(
        Phaser.Math.Interpolation.QuadraticBezier(t, source.x, control.x, destination.x),
        Phaser.Math.Interpolation.QuadraticBezier(t, source.y, control.y, destination.y),
      );
    },
    onStop: releaseTrail,
    onComplete: () => {
      const destination = getTarget();
      if (destination) {
        trail.stopFollow();
        trail.emitParticleAt(destination.x, destination.y, 14);
        animateImpact(scene, destination, amount);
      }
      releaseTrail();
    },
  });
}

function animateImpact(scene: Phaser.Scene, position: Point, amount: number) {
  const flash = scene.add.circle(position.x, position.y, 30, 0xffd66b, 0.34)
    .setStrokeStyle(2, 0xffe6a3, 0.9)
    .setDepth(effectDepth);
  scene.tweens.add({
    targets: flash,
    scale: { from: 0.6, to: 2.4 },
    alpha: 0,
    duration: 340,
    ease: "Cubic.easeOut",
    onComplete: () => flash.destroy(),
  });

  const label = scene.add.text(position.x, position.y - 20, `+${amount}`, {
    fontSize: 25,
    fontStyle: "bold",
    color: "#ffe092",
    stroke: "#3d260d",
    strokeThickness: 4,
  }).setOrigin(0.5).setDepth(effectDepth + 1);
  scene.tweens.add({
    targets: label,
    y: position.y - 83,
    alpha: { from: 1, to: 0, delay: 230, duration: 440 },
    duration: 670,
    ease: "Cubic.easeOut",
    onComplete: () => label.destroy(),
  });
}
