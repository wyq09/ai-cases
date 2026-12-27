# Skyrail Cascade · 天空滑道

[打开游戏](./index.html)　·　[设计稿](./DESIGN.md)　·　[关卡与路径](./src/levels.js)

驾驶红白悬浮机甲穿越瀑布峡谷。沿金环链补充能量，提前向金轨入口靠拢，滑过障碍。粉色跳台会自动起飞，空中可以转向穿环加速，漏环后仍会落回赛道。八关全部开放，选关页记录每关最佳时间和最高评级。

Open **index.html** in a WebGL 2 browser. The complete game runs offline, including its original 132 BPM Web Audio score. Choose any of eight stages or ride Endless Cascade. Follow the gold rings, steer onto rails, jump over striped barriers and line up with the cyan hoops. The pink ramps launch automatically.

![瀑崖云道](./shots/cascade.png)

## 操作 / Controls

|动作 Action|键盘 Keyboard|触屏 Touch|
|---|---|---|
|转向 Steer|A / D 或 ← / →|拖动或按住方向键|
|跳跃 Jump|Space / W / ↑|上滑或点 JUMP|
|加速 Boost|Shift|点 BOOST|
|暂停 Pause|P / Esc|右上角 Ⅱ|
|重开 Restart|R|暂停后点重试|

一次加速消耗 25 点能量。路障会降低速度并清空当前连击。评级按收集率计算。暂停菜单可以关闭提示，无尽模式从暂停菜单结算。每 900 米进入下一区段，逐步提高巡航速度。距离、金环、最高连击和积分分别保留个人最佳纪录。存档保存在当前浏览器的 localStorage 中。切换浏览器或移动文件后可能使用不同的存档。

The title screen offers Auto, High and Eco rendering. Sound starts after the first interaction. Pause to disable hints or finish an endless run. Best times, grades, endless records and settings are stored locally when storage is available.

[标题画面](./shots/title.png) · [峡谷俯冲](./shots/drop.png) · [高架金轨](./shots/grind.png) · [太阳引擎](./shots/sun.png) · [终点](./shots/finish.png) · [手机竖屏](./shots/portrait.png) · [手机横屏](./shots/landscape.png)

## 构建与检查 / Build and test

在仓库根目录运行以下命令，无需安装 npm 包。

```sh
python3 skyrail-cascade/build.py
node skyrail-cascade/test/run.mjs
node scripts/lint-repo.mjs --case skyrail-cascade
```

构建器将 src 下的页面、样式、脚本、本地 Three.js r170 与 **Blender 5.2 Cycles（Metal GPU）离线烘焙的 PBR/植被高清 WebP 资产**（层状赤陶岩壁 Albedo+Normal、草地 Albedo+Normal、五瓣樱花簇、翠绿叶簇、路边野花草丛条带、金属拉丝赛道法线，由 [tools/bake_assets.py](./tools/bake_assets.py) 烘焙）合并为单个零外部资源的 `index.html`（约 1.87 MB，`file://` 离线即开）。Three.js 使用 [MIT 许可](./vendor/LICENSE-three.txt)。渲染管线配备 **实时路面平面镜面反射（Planar Reflection）**、**WebGL2 4× MSAA HalfFloat 选择性 HDR Bloom 与 ACES 微锐化后期**、跟随主角的 **2048² 实时阴影** 及双面透光植被着色器。手机局域网游玩可运行 `node skyrail-cascade/serve.mjs` 扫码直连。

```sh
python3 skyrail-cascade/build.py
node skyrail-cascade/test/run.mjs
node skyrail-cascade/test/ego.mjs
node scripts/lint-repo.mjs --case skyrail-cascade
```

物理步长上限为 1/120 秒。每个模块长 300 米。渲染层以当前模块为坐标原点，保留上一段、当前段及前方两段，离场时释放独立网格、材质与纹理。无尽模式按序号确定模块，支持直接跳到远处位置。CPU 逻辑测试覆盖八关跑程、曲线、判定、成绩与一万段无尽模块。

## 定位与回归 / QA

浏览器控制台中的 window.__SKYRAIL__ 提供以下接口。关卡序号从 0 到 7，无尽模式为 -1。手动定位和步进不写入正式成绩。

```js
const api = window.__SKYRAIL__
api.startStage(0)
api.events()               // 当前关的机关及米数
api.seek(2216)             // 以米为单位，金轨区间自动附轨
api.freeze()               // 保留 HUD 的静帧
api.state                  // 或 api.getState()
api.freeze(false)
api.steer(-1)              // -1 至 1，0 为松手
api.jump()
api.boost()
api.teleport(0.75)         // 0 到 1 为关卡进度，无尽按首个 900 米计算
api.advance(0.5)           // 步进秒数并定格
api.startEndless()
api.stats()                // 渲染器的几何、纹理和绘制计数
api.home()
```

首关可用 seek 定位到 62 米的加速带前、720 米的路障前、1540 米的跳台、1620 米的俯冲、2216 米的金轨、3409 米的太阳引擎前及 4468 米的终点前。
