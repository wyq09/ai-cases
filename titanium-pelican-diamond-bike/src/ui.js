// Minimal luxury HUD controller with segmented buttons, keyboard shortcuts, and live mechanical telemetry.

function bindUI(app) {
  const hud = document.getElementById('hud');
  const dock = document.getElementById('control-dock');
  const btnToggleHud = document.getElementById('btn-toggle-hud');
  const btnBurst = document.getElementById('btn-flash-burst');
  const btnPause = document.getElementById('btn-pause');
  const btnFish = document.getElementById('btn-fish');
  const btnGoggles = document.getElementById('btn-goggles');
  const btnAudio = document.getElementById('btn-audio');
  const speedSlider = document.getElementById('speed-slider');
  const speedVal = document.getElementById('speed-val');

  const telSpeed = document.getElementById('tel-speed');
  const telRpm = document.getElementById('tel-rpm');
  const telWheel = document.getElementById('tel-wheel');

  const setActiveInGroup = (groupName, value) => {
    const group = document.querySelector(`.seg-group[data-group="${groupName}"]`);
    if (!group) return;
    group.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.val === value);
    });
  };

  document.querySelectorAll('.seg-group').forEach((group) => {
    const groupName = group.dataset.group;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const val = btn.dataset.val;
      setActiveInGroup(groupName, val);
      if (groupName === 'bling') app.setBling(val);
      if (groupName === 'theme') app.setTheme(val);
      if (groupName === 'mode') app.setMode(val);
      if (groupName === 'cam') app.setCameraPreset(val);
    });
  });

  btnToggleHud.addEventListener('click', () => {
    dock.classList.toggle('collapsed');
    btnToggleHud.textContent = dock.classList.contains('collapsed') ? '展开' : '控制台';
  });

  btnBurst.addEventListener('click', () => app.triggerBurst());

  btnPause.addEventListener('click', () => {
    const paused = !app.getState().paused;
    app.setPaused(paused);
    btnPause.classList.toggle('active', paused);
    btnPause.textContent = paused ? '继续' : '暂停';
  });

  btnFish.addEventListener('click', () => {
    const next = !app.getState().showFish;
    app.setShowFish(next);
    btnFish.classList.toggle('active', next);
  });

  btnGoggles.addEventListener('click', () => {
    const next = !app.getState().showGoggles;
    app.setShowGoggles(next);
    btnGoggles.classList.toggle('active', next);
  });

  btnAudio.addEventListener('click', () => {
    const next = app.toggleAudio();
    btnAudio.classList.toggle('active', next);
    btnAudio.textContent = next ? '音效: 开' : '音效: 关';
  });

  speedSlider.addEventListener('input', () => {
    const v = parseFloat(speedSlider.value);
    app.setSpeedMultiplier(v);
    speedVal.textContent = `${v.toFixed(2)}×`;
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      app.triggerBurst();
    } else if (e.key === 'h' || e.key === 'H') {
      hud.classList.toggle('hidden');
    } else if (e.key === 'p' || e.key === 'P') {
      btnPause.click();
    }
  });

  function updateTelemetry(state) {
    telSpeed.textContent = state.speedKmh.toFixed(1);
    telRpm.textContent = Math.round(state.rpm);
    const deg = ((state.wheelAngle * 180) / Math.PI) % 360;
    telWheel.textContent = `${Math.round((deg + 360) % 360)}°`;
  }

  return {
    updateTelemetry,
    syncControls(state) {
      setActiveInGroup('bling', state.bling);
      setActiveInGroup('theme', state.theme);
      setActiveInGroup('mode', state.mode);
      setActiveInGroup('cam', state.camPreset);
      speedSlider.value = String(state.speedMultiplier);
      speedVal.textContent = `${state.speedMultiplier.toFixed(2)}×`;
      btnPause.classList.toggle('active', state.paused);
      btnPause.textContent = state.paused ? '继续' : '暂停';
      btnFish.classList.toggle('active', state.showFish);
      btnGoggles.classList.toggle('active', state.showGoggles);
    },
  };
}

window.PELICAN_UI = {
  bindUI,
};
