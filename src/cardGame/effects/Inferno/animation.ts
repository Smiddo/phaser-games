import { config } from "../../config";

const emberTexture = "cardGameInfernoEmber";

export function animateInferno(
  scene: Phaser.Scene,
  card: Phaser.GameObjects.Container,
  width: number,
  height: number,
) {
  if (!scene.textures.exists(emberTexture)) {
    const ember = scene.make.graphics({ x: 0, y: 0 }, false);
    ember.fillStyle(0xfa3f0d, 0.22).fillEllipse(12, 16, 24, 32);
    ember.fillStyle(0xff6319, 0.65).fillEllipse(12, 17, 15, 23);
    ember.fillStyle(0xffae38, 0.9).fillEllipse(12, 18, 9, 15);
    ember.fillStyle(0xffeb9f).fillEllipse(12, 19, 4, 7);
    ember.generateTexture(emberTexture, 24, 32);
    ember.destroy();
  }

  const fire = scene.add.particles(0, 0, emberTexture, {
    emitZone: {
      type: "random",
      source: {
        getRandomPoint(point: Phaser.Types.Math.Vector2Like) {
          point.x = (Math.random() - 0.5) * width * 0.68;
          point.y = (Math.random() - 0.5) * 16;
        },
      },
    },
    duration: 370,
    frequency: 29,
    quantity: 3,
    lifespan: { min: 240, max: 470 },
    speedX: { min: -35, max: 35 },
    speedY: { min: -165, max: -75 },
    scale: { start: 0.82, end: 0.08 },
    alpha: { start: 1, end: 0 },
  }).setDepth(config.DEPTH.CARD + 2);

  fire.startFollow(card, width / 2, height * 0.85);
  fire.once("complete", () => fire.destroy());
}
