# 24K 钛合金鹈鹕 · 钻石自行车（AU-TI PELICAN × DIAMOND VELO）

零外部依赖的 WebGL / Three.js r170 单文件 3D 交互展示，双击打开 [index.html](index.html) 即可在现代浏览器中离线运行。

## 核心亮点

- **严格物理联动**：
  - 传动比锁定 `52:16 = 3.25`（`wheelAngle = crankAngle * 3.25`）。
  - 地面赛道滚动与车轮周长 `wheelAngle * R_WHEEL` 严格耦合（零打滑，刻度线直观可验）。
  - 精确 2D 外公切线闭环链条求解器驱动 92 节 24K 金与钻石滚轴链节。
  - 真实倾斜头管转向轴、2-Cross 切向编织辐条、镂空碟刹与对向卡钳、自平踏板。
  - 鹈鹕双腿与双翼使用解析 2-Bone IK 分别严格锁定于踏板顶面与公路弯把握把点。
  - 标志性黄金琉璃喉囊使用弹簧-阻尼动力学（Spring-Damper），随踏频与起跳产生惯性晃动。
- **真实光学反射与钻石火彩**：
  - 定制程序化 HDR 摄影棚 `PMREMGenerator` 环境贴图 + 微观拉丝/锻锤法线与羽鳞凹凸贴图。
  - 24K 钛合金采用 `MeshPhysicalMaterial` 薄膜干涉虹彩（`iridescence`）与清漆层（`clearcoat`）。
  - 全车钻石使用自定义 GLSL 五波长光谱色散着色器（`IOR = 2.417`、双次全内反射与切面闪光尖峰）。
  - 黑曜石 T 台采用实时平面镜像反射（Planar Mirror RenderTarget）与物理弹跳火花粒子。
- **闪瞎狗眼多通 HDR 后期管线**：
  - `HalfFloatType` HDR 渲染 -> 软膝高光提取 -> 多级 Gaussian Bloom -> 变形宽银幕水平拉丝眩光 -> 6 芒钻石星芒 -> 径向色散与 Ghost 光斑 -> ACES Filmic 色调映射。
  - 提供 **典藏 / 超耀 / 致盲** 三档闪耀等级，以及 `Space` 一键耀斑冲刺。

## 重新构建

修改 `src/` 下任意模块后运行：

```bash
python3 titanium-pelican-diamond-bike/build.py
```
