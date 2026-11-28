(() => {
    const canvas = document.getElementById('gameCanvas');
    const context = canvas.getContext('2d');
    const scoreDisplay = document.getElementById('score');
    const bestDisplay = document.getElementById('bestScore');
    const speedDisplay = document.getElementById('speed');
    const pointsDisplay = document.getElementById('points');
    const message = document.getElementById('gameMessage');
    const garageMessage = document.getElementById('garageMessage');
    const startButton = document.getElementById('startButton');
    const overlay = document.getElementById('gameOverlay');
    const overlayTitle = document.getElementById('overlayTitle');
    const overlayHint = document.getElementById('overlayHint');
    const overlayButton = document.getElementById('overlayButton');
    const laneCount = 5;
    const bestKey = 'beauslush-highway-best';
    const pointsKey = 'beauslush-highway-points';
    const unlockedVehiclesKey = 'beauslush-highway-vehicles';
    const selectedVehicleKey = 'beauslush-highway-selected-vehicle';
    const unlockedPaintsKey = 'beauslush-highway-paints';
    const selectedPaintKey = 'beauslush-highway-selected-paint';
    const carColors = ['#ff5268', '#ffc64a', '#8a72ff', '#48d8c6', '#f28c45', '#e9efff'];
    const vehicleColors = {
        car: '#328df2',
        van: '#328df2',
        lorry: '#328df2',
        motorcycle: '#328df2',
        racecar: '#328df2'
    };
    const vehicles = Array.from(document.querySelectorAll('.rush-vehicle')).map(button => ({
        id: button.dataset.vehicle,
        name: button.querySelector('strong').textContent,
        price: Number(button.dataset.price),
        button
    }));
    const vehicleIds = new Set(vehicles.map(vehicle => vehicle.id));
    const paints = Array.from(document.querySelectorAll('.rush-color')).map(button => ({
        id: button.dataset.color,
        name: button.querySelector('strong').textContent,
        price: Number(button.dataset.price),
        color: button.dataset.hex || '',
        button
    }));
    const paintIds = new Set(paints.map(paint => paint.id));
    const laneChangeDuration = .22;
    let points = Math.max(0, Number.parseInt(localStorage.getItem(pointsKey) || '0', 10) || 0);
    const unlockedVehicles = new Set(
        (localStorage.getItem(unlockedVehiclesKey) || 'car')
            .split(',')
            .filter(vehicleId => vehicleIds.has(vehicleId))
    );
    unlockedVehicles.add('car');
    let selectedVehicleId = localStorage.getItem(selectedVehicleKey) || 'car';
    if (!unlockedVehicles.has(selectedVehicleId)) selectedVehicleId = 'car';
    const unlockedPaints = new Set(
        (localStorage.getItem(unlockedPaintsKey) || 'original')
            .split(',')
            .filter(paintId => paintIds.has(paintId))
    );
    unlockedPaints.add('original');
    let selectedPaintId = localStorage.getItem(selectedPaintKey) || 'original';
    if (!unlockedPaints.has(selectedPaintId)) selectedPaintId = 'original';
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let playerLane = 2;
    let targetLane = 2;
    let laneChangeStart = 2;
    let laneChangeProgress = 1;
    let traffic = [];
    let roadOffset = 0;
    let elapsed = 0;
    let distance = 0;
    let pointsAwardedThisRun = 0;
    let spawnClock = 0;
    let lastFrame = 0;
    let animationFrame = 0;
    let restartTimer = 0;
    let state = 'ready';
    let swipeStart = null;
    let bestScore = Number(localStorage.getItem(bestKey)) || 0;

    function resizeCanvas() {
        const bounds = canvas.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        width = bounds.width;
        height = bounds.height;
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        draw();
    }

    function roadMetrics() {
        const roadWidth = width * .76;
        const roadLeft = (width - roadWidth) / 2;
        return { roadWidth, roadLeft, laneWidth: roadWidth / laneCount };
    }

    function laneCenter(lane) {
        const road = roadMetrics();
        return road.roadLeft + road.laneWidth * (lane + .5);
    }

    function carSize() {
        const laneWidth = roadMetrics().laneWidth;
        return { width: laneWidth * .57, height: laneWidth * 1.05 };
    }

    function vehicleSize(type) {
        const laneWidth = roadMetrics().laneWidth;
        if (type === 'lorry') return { width: laneWidth * .78, height: laneWidth * 1.8 };
        if (type === 'van') return { width: laneWidth * .7, height: laneWidth * 1.38 };
        if (type === 'motorcycle') return { width: laneWidth * .34, height: laneWidth * .92 };
        if (type === 'racecar') return { width: laneWidth * .53, height: laneWidth * .98 };
        return carSize();
    }

    function roundedRect(x, y, w, h, radius) {
        context.beginPath();
        context.roundRect(x, y, w, h, radius);
    }

    function bodyPaint(x, y, carWidth, carHeight, color) {
        const paint = context.createLinearGradient(x, y, x + carWidth, y + carHeight);
        if (color === 'rainbow') {
            paint.addColorStop(0, '#ff0000');
            paint.addColorStop(.17, '#ff7f00');
            paint.addColorStop(.33, '#ffff00');
            paint.addColorStop(.5, '#00c853');
            paint.addColorStop(.67, '#0066ff');
            paint.addColorStop(.83, '#4b0082');
            paint.addColorStop(1, '#9400d3');
        } else {
            paint.addColorStop(0, shade(color, .2));
            paint.addColorStop(.48, color);
            paint.addColorStop(1, shade(color, -.22));
        }
        return paint;
    }

    function drawCar(centerX, y, color, player = false, size = carSize(), type = 'car') {
        const carWidth = size.width;
        const carHeight = size.height;
        const x = centerX - carWidth / 2;
        const radius = Math.max(4, carWidth * .18);

        context.fillStyle = 'rgba(0,0,0,.28)';
        roundedRect(x - 2, y + 3, carWidth + 4, carHeight, radius + 1);
        context.fill();
        if (type === 'motorcycle') {
            const bodyGradient = bodyPaint(centerX - carWidth * .35, y, carWidth * .7, carHeight, color);
            context.fillStyle = '#111a27';
            roundedRect(centerX - carWidth * .19, y + carHeight * .045, carWidth * .38, carHeight * .23, carWidth * .18);
            context.fill();
            roundedRect(centerX - carWidth * .19, y + carHeight * .74, carWidth * .38, carHeight * .21, carWidth * .18);
            context.fill();
            context.strokeStyle = '#b9c9d8';
            context.lineWidth = Math.max(1, carWidth * .055);
            context.beginPath();
            context.moveTo(centerX - carWidth * .3, y + carHeight * .26);
            context.lineTo(centerX + carWidth * .3, y + carHeight * .26);
            context.moveTo(centerX, y + carHeight * .24);
            context.lineTo(centerX, y + carHeight * .78);
            context.stroke();
            context.fillStyle = bodyGradient;
            context.beginPath();
            context.ellipse(centerX, y + carHeight * .46, carWidth * .28, carHeight * .19, 0, 0, Math.PI * 2);
            context.fill();
            context.fillStyle = '#273448';
            context.beginPath();
            context.ellipse(centerX, y + carHeight * .65, carWidth * .22, carHeight * .15, 0, 0, Math.PI * 2);
            context.fill();
            context.fillStyle = '#d4e5f5';
            context.fillRect(centerX - carWidth * .12, y + carHeight * .31, carWidth * .24, carHeight * .055);
            context.fillStyle = '#151d29';
            context.beginPath();
            context.arc(centerX, y + carHeight * .34, carWidth * .14, 0, Math.PI * 2);
            context.fill();
            context.fillStyle = bodyGradient;
            context.beginPath();
            context.arc(centerX, y + carHeight * .34, carWidth * .095, 0, Math.PI * 2);
            context.fill();
            context.fillStyle = player ? '#fff6b8' : '#f8f6df';
            context.beginPath();
            context.ellipse(centerX, y + carHeight * .09, carWidth * .13, carHeight * .035, 0, 0, Math.PI * 2);
            context.fill();
            context.fillStyle = '#ff5268';
            context.fillRect(centerX - carWidth * .11, y + carHeight * .91, carWidth * .22, Math.max(1.5, carHeight * .025));
            return;
        }
        context.fillStyle = '#111a27';
        context.fillRect(x - 3, y + carHeight * .2, 5, carHeight * .22);
        context.fillRect(x + carWidth - 2, y + carHeight * .2, 5, carHeight * .22);
        context.fillRect(x - 3, y + carHeight * .68, 5, carHeight * .2);
        context.fillRect(x + carWidth - 2, y + carHeight * .68, 5, carHeight * .2);

        const paint = bodyPaint(x, y, carWidth, carHeight, color);
        context.fillStyle = paint;
        roundedRect(x, y, carWidth, carHeight, radius);
        context.fill();

        if (type === 'van') {
            context.fillStyle = 'rgba(255,255,255,.28)';
            context.fillRect(x + carWidth * .12, y + carHeight * .48, carWidth * .76, carHeight * .3);
            context.fillStyle = 'rgba(19,31,49,.55)';
            context.fillRect(x + carWidth * .12, y + carHeight * .48, carWidth * .08, carHeight * .3);
            context.fillRect(x + carWidth * .8, y + carHeight * .48, carWidth * .08, carHeight * .3);
        }

        if (type === 'racecar') {
            context.fillStyle = color === 'rainbow' ? '#4b0082' : shade(color, -.35);
            context.fillRect(x - carWidth * .1, y + carHeight * .86, carWidth * 1.2, carHeight * .055);
            context.fillRect(x + carWidth * .12, y + carHeight * .91, carWidth * .12, carHeight * .06);
            context.fillRect(x + carWidth * .76, y + carHeight * .91, carWidth * .12, carHeight * .06);
            context.fillStyle = bodyPaint(x, y, carWidth, carHeight, color);
            context.beginPath();
            context.moveTo(x + carWidth * .16, y + carHeight * .28);
            context.lineTo(centerX, y + carHeight * .025);
            context.lineTo(x + carWidth * .84, y + carHeight * .28);
            context.closePath();
            context.fill();
            context.fillStyle = '#fff';
            context.fillRect(centerX - carWidth * .04, y + carHeight * .43, carWidth * .08, carHeight * .4);
            context.fillStyle = 'rgba(255,255,255,.55)';
            context.fillRect(x + carWidth * .16, y + carHeight * .52, carWidth * .08, carHeight * .25);
            context.fillRect(x + carWidth * .76, y + carHeight * .52, carWidth * .08, carHeight * .25);
        }

        if (type === 'lorry') {
            const trailer = context.createLinearGradient(x, y + carHeight * .3, x + carWidth, y + carHeight);
            trailer.addColorStop(0, '#f4f7ff');
            trailer.addColorStop(.5, '#d6e0ef');
            trailer.addColorStop(1, '#abbdd4');
            context.fillStyle = trailer;
            roundedRect(x + carWidth * .1, y + carHeight * .31, carWidth * .8, carHeight * .63, radius * .55);
            context.fill();
            context.strokeStyle = 'rgba(58,79,107,.25)';
            context.lineWidth = Math.max(1, carWidth * .025);
            context.beginPath();
            context.moveTo(x + carWidth * .18, y + carHeight * .47);
            context.lineTo(x + carWidth * .82, y + carHeight * .47);
            context.moveTo(x + carWidth * .18, y + carHeight * .76);
            context.lineTo(x + carWidth * .82, y + carHeight * .76);
            context.stroke();
            context.fillStyle = bodyPaint(x, y, carWidth, carHeight, color);
            roundedRect(x + carWidth * .08, y + carHeight * .04, carWidth * .84, carHeight * .31, radius * .65);
            context.fill();
            context.fillStyle = 'rgba(19,31,49,.86)';
            roundedRect(x + carWidth * .2, y + carHeight * .09, carWidth * .6, carHeight * .16, radius * .45);
            context.fill();
            context.fillStyle = '#111a27';
            context.fillRect(x - 3, y + carHeight * .43, 5, carHeight * .12);
            context.fillRect(x + carWidth - 2, y + carHeight * .43, 5, carHeight * .12);
            context.fillRect(x - 3, y + carHeight * .76, 5, carHeight * .12);
            context.fillRect(x + carWidth - 2, y + carHeight * .76, 5, carHeight * .12);
        }

        context.fillStyle = player ? '#153a45' : 'rgba(19,31,49,.86)';
        const windowHeight = type === 'lorry' ? .14 : type === 'van' ? .2 : type === 'racecar' ? .17 : .25;
        roundedRect(x + carWidth * .16, y + carHeight * .17, carWidth * .68, carHeight * windowHeight, radius * .55);
        context.fill();
        context.fillStyle = 'rgba(203,241,255,.55)';
        context.fillRect(x + carWidth * .22, y + carHeight * .2, carWidth * .56, carHeight * .025);
        context.fillStyle = player ? '#fff6b8' : '#f8f6df';
        context.fillRect(x + carWidth * .13, y + carHeight * .06, carWidth * .19, Math.max(2, carHeight * .045));
        context.fillRect(x + carWidth * .68, y + carHeight * .06, carWidth * .19, Math.max(2, carHeight * .045));
        context.fillStyle = player ? '#ff5971' : '#ff425a';
        context.fillRect(x + carWidth * .13, y + carHeight * .88, carWidth * .2, Math.max(2, carHeight * .045));
        context.fillRect(x + carWidth * .67, y + carHeight * .88, carWidth * .2, Math.max(2, carHeight * .045));

        if (player) {
            context.fillStyle = 'rgba(255,255,255,.7)';
            context.fillRect(centerX - carWidth * .035, y + carHeight * .48, carWidth * .07, carHeight * .27);
        }
    }

    function shade(hex, amount) {
        const value = Number.parseInt(hex.slice(1), 16);
        const red = Math.max(0, Math.min(255, (value >> 16) + Math.round(255 * amount)));
        const green = Math.max(0, Math.min(255, ((value >> 8) & 255) + Math.round(255 * amount)));
        const blue = Math.max(0, Math.min(255, (value & 255) + Math.round(255 * amount)));
        return `rgb(${red}, ${green}, ${blue})`;
    }

    function drawTree(centerX, centerY, scale) {
        const unit = width / 470;
        const canopy = Math.max(5, width * .025 * scale);
        context.fillStyle = 'rgba(25,63,46,.24)';
        context.beginPath();
        context.ellipse(centerX, centerY + canopy * 1.1, canopy * 1.2, canopy * .42, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#795438';
        context.fillRect(centerX - unit * scale, centerY - canopy * .2, unit * 2, canopy * 1.05);
        context.fillStyle = '#287c50';
        context.beginPath();
        context.arc(centerX, centerY - canopy * .55, canopy * .86, 0, Math.PI * 2);
        context.arc(centerX - canopy * .55, centerY - canopy * .12, canopy * .63, 0, Math.PI * 2);
        context.arc(centerX + canopy * .55, centerY - canopy * .1, canopy * .65, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#49a867';
        context.beginPath();
        context.arc(centerX - canopy * .2, centerY - canopy * .7, canopy * .47, 0, Math.PI * 2);
        context.arc(centerX + canopy * .44, centerY - canopy * .32, canopy * .36, 0, Math.PI * 2);
        context.fill();
    }

    function drawFlower(centerX, centerY, color, scale) {
        const petal = Math.max(1.2, width * .0045 * scale);
        context.strokeStyle = '#388650';
        context.lineWidth = Math.max(1, width * .0025);
        context.beginPath();
        context.moveTo(centerX, centerY + petal);
        context.lineTo(centerX - petal * .15, centerY + petal * 3);
        context.stroke();
        context.fillStyle = '#f6df68';
        context.beginPath();
        context.ellipse(centerX - petal, centerY, petal, petal * .7, -.5, 0, Math.PI * 2);
        context.ellipse(centerX + petal, centerY, petal, petal * .7, .5, 0, Math.PI * 2);
        context.ellipse(centerX, centerY - petal, petal * .7, petal, 0, 0, Math.PI * 2);
        context.ellipse(centerX, centerY + petal, petal * .7, petal, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = color;
        context.beginPath();
        context.arc(centerX, centerY, petal * .58, 0, Math.PI * 2);
        context.fill();
    }

    function draw() {
        if (!width || !height) return;
        const road = roadMetrics();
        context.clearRect(0, 0, width, height);
        const scenery = context.createLinearGradient(0, 0, 0, height);
        scenery.addColorStop(0, '#1d6452');
        scenery.addColorStop(1, '#123f3b');
        context.fillStyle = scenery;
        context.fillRect(0, 0, width, height);

        for (let side = 0; side < 2; side++) {
            const x = side === 0 ? 0 : road.roadLeft + road.roadWidth;
            const w = side === 0 ? road.roadLeft : width - x;
            const grass = context.createLinearGradient(x, 0, x + w, height);
            grass.addColorStop(0, '#4b9b66');
            grass.addColorStop(1, '#286746');
            context.fillStyle = grass;
            context.fillRect(x, 0, w, height);
            const treeCenter = x + w * (side === 0 ? .43 : .57);
            const flowersCenter = x + w * (side === 0 ? .86 : .14);
            for (let y = (roadOffset * .72 % 190) - 38; y < height; y += 190) {
                const scale = .65 + Math.max(0, y / height) * .55;
                drawTree(treeCenter, y, scale);
            }
            for (let y = (roadOffset * .82 % 54) - 15; y < height; y += 54) {
                const colors = ['#fa7f9b', '#fff2a1', '#a8a2ff'];
                const color = colors[Math.floor(Math.abs(y + roadOffset) / 54) % colors.length];
                drawFlower(flowersCenter, y, color, .7 + Math.max(0, y / height) * .35);
            }
        }

        const asphalt = context.createLinearGradient(road.roadLeft, 0, road.roadLeft + road.roadWidth, height);
        asphalt.addColorStop(0, '#394355');
        asphalt.addColorStop(.5, '#252f40');
        asphalt.addColorStop(1, '#394355');
        context.fillStyle = asphalt;
        context.fillRect(road.roadLeft, 0, road.roadWidth, height);
        context.fillStyle = 'rgba(255,255,255,.08)';
        context.fillRect(road.roadLeft + road.roadWidth * .04, 0, road.roadWidth * .012, height);
        context.fillRect(road.roadLeft + road.roadWidth * .95, 0, road.roadWidth * .012, height);

        const dashHeight = Math.max(18, height * .047);
        const dashGap = dashHeight * 1.35;
        context.fillStyle = 'rgba(224,235,248,.72)';
        for (let lane = 1; lane < laneCount; lane++) {
            const x = road.roadLeft + road.laneWidth * lane;
            for (let y = (roadOffset % (dashHeight + dashGap)) - dashHeight; y < height; y += dashHeight + dashGap) {
                roundedRect(x - 1.2, y, 2.4, dashHeight, 2);
                context.fill();
            }
        }

        traffic.forEach(car => drawCar(laneCenter(car.lane), car.y, car.color, false, vehicleSize(car.type), car.type));
        const playerVehicle = vehicles.find(vehicle => vehicle.id === selectedVehicleId) || vehicles[0];
        const playerSize = vehicleSize(playerVehicle.id);
        const playerY = height * .78;
        if (state !== 'crashed') {
            drawCar(laneCenter(playerLane), playerY, getVehicleColor(playerVehicle.id), true, playerSize, playerVehicle.id);
        }
        if (state === 'crashed') {
            context.fillStyle = 'rgba(255,68,95,.18)';
            context.fillRect(0, 0, width, height);
        }
    }

    function getVehicleColor(vehicleId) {
        if (selectedPaintId === 'original') return vehicleColors[vehicleId];
        const paint = paints.find(option => option.id === selectedPaintId);
        return paint?.color || vehicleColors[vehicleId];
    }

    function updateHud() {
        scoreDisplay.textContent = Math.floor(distance).toLocaleString();
        speedDisplay.textContent = state === 'ready' ? '0' : String(Math.round(40 + (currentSpeed() - 350) * .62));
        bestDisplay.textContent = bestScore.toLocaleString();
    }

    function updateGarage() {
        pointsDisplay.textContent = points.toLocaleString();
        vehicles.forEach(vehicle => {
            const owned = unlockedVehicles.has(vehicle.id);
            const selected = selectedVehicleId === vehicle.id;
            const action = vehicle.button.querySelector('.rush-vehicle-action');
            vehicle.button.setAttribute('aria-pressed', String(selected));
            vehicle.button.querySelector('small').textContent = vehicle.price === 0
                ? 'Pre-owned · Free'
                : `${vehicle.price} points`;
            action.textContent = selected
                ? 'Selected'
                : owned
                    ? 'Choose'
                    : points >= vehicle.price
                        ? 'Buy'
                        : `Need ${vehicle.price - points} more`;
        });
        updatePaintShop();
    }

    function updatePaintShop() {
        paints.forEach(paint => {
            const owned = unlockedPaints.has(paint.id);
            const selected = selectedPaintId === paint.id;
            const action = paint.button.querySelector('.rush-color-action');
            paint.button.setAttribute('aria-pressed', String(selected));
            paint.button.querySelector('small').textContent = paint.price === 0
                ? 'Free'
                : `${paint.price} points`;
            action.textContent = selected
                ? 'Selected'
                : owned
                    ? 'Use'
                    : points >= paint.price
                        ? 'Buy'
                        : `Need ${paint.price - points} more`;
        });
    }

    function saveUnlockedVehicles() {
        localStorage.setItem(unlockedVehiclesKey, Array.from(unlockedVehicles).join(','));
    }

    function saveUnlockedPaints() {
        localStorage.setItem(unlockedPaintsKey, Array.from(unlockedPaints).join(','));
    }

    function awardPointsForDistance() {
        const pointsEarned = Math.floor(distance / 10) - pointsAwardedThisRun;
        if (pointsEarned <= 0) return;
        pointsAwardedThisRun += pointsEarned;
        points += pointsEarned;
        localStorage.setItem(pointsKey, String(points));
        updateGarage();
        garageMessage.textContent = `+${pointsEarned} point${pointsEarned === 1 ? '' : 's'} earned.`;
    }

    function currentSpeed() {
        return Math.min(350 + elapsed * 14, 760);
    }

    function update(delta) {
        if (state !== 'running') return;
        elapsed += delta;
        if (laneChangeProgress < 1) {
            laneChangeProgress = Math.min(1, laneChangeProgress + delta / laneChangeDuration);
            const easedProgress = laneChangeProgress * laneChangeProgress * (3 - 2 * laneChangeProgress);
            playerLane = laneChangeStart + (targetLane - laneChangeStart) * easedProgress;
        }
        const speed = currentSpeed();
        distance += speed * delta * .035;
        awardPointsForDistance();
        roadOffset = (roadOffset + speed * delta) % 2000;
        spawnClock += delta;
        const spawnInterval = Math.max(.38, 1.02 - elapsed * .021);

        if (spawnClock >= spawnInterval) {
            spawnClock -= spawnInterval;
            spawnTraffic();
        }
        traffic.forEach(car => {
            car.y += speed * delta * (car.speedFactor || 1);
        });
        traffic = traffic.filter(car => car.y < height + vehicleSize(car.type).height);

        const playerY = height * .78;
        const playerVehicle = vehicles.find(vehicle => vehicle.id === selectedVehicleId) || vehicles[0];
        const playerSize = vehicleSize(playerVehicle.id);
        const playerCenter = laneCenter(playerLane);
        const playerLeft = playerCenter - playerSize.width * .39;
        const playerRight = playerCenter + playerSize.width * .39;
        for (const car of traffic) {
            const enemySize = vehicleSize(car.type);
            const enemyX = laneCenter(car.lane);
            const overlapsHorizontally = playerLeft < enemyX + enemySize.width * .38 &&
                playerRight > enemyX - enemySize.width * .38;
            const overlapsVertically = playerY < car.y + enemySize.height * .82 &&
                playerY + playerSize.height * .86 > car.y + enemySize.height * .12;
            if (overlapsHorizontally && overlapsVertically) {
                crash();
                return;
            }
        }
        updateHud();
    }

    function spawnTraffic() {
        const available = Array.from({ length: laneCount }, (_, lane) => lane)
            .filter(lane => traffic.every(car => car.lane !== lane || car.y > height * .24));
        if (!available.length) return;
        const lanes = [];
        const carCount = elapsed > 30 && Math.random() < .18
            ? 3
            : elapsed > 16 && Math.random() < .6
                ? 2
                : elapsed > 7 && Math.random() < .3
                    ? 2
                    : 1;
        while (lanes.length < Math.min(carCount, available.length)) {
            const index = Math.floor(Math.random() * available.length);
            lanes.push(available.splice(index, 1)[0]);
        }
        lanes.forEach(lane => {
            const roll = Math.random();
            const type = roll > .88 ? 'motorcycle' : roll > .72 ? 'lorry' : roll > .43 ? 'van' : 'car';
            traffic.push({
                lane,
                y: -vehicleSize(type).height - Math.random() * height * .2,
                color: carColors[Math.floor(Math.random() * carColors.length)],
                type,
                speedFactor: .88 + Math.random() * .32
            });
        });
    }

    function changeLane(step) {
        if (state === 'ready' || state === 'crashed') {
            startGame();
        }
        if (state !== 'running') return;
        if (laneChangeProgress < 1) return;
        const nextLane = Math.max(0, Math.min(laneCount - 1, targetLane + step));
        if (nextLane === targetLane) return;
        laneChangeStart = playerLane;
        targetLane = nextLane;
        laneChangeProgress = 0;
    }

    function startGame() {
        window.clearTimeout(restartTimer);
        restartTimer = 0;
        state = 'running';
        playerLane = 2;
        targetLane = 2;
        laneChangeStart = 2;
        laneChangeProgress = 1;
        traffic = [];
        roadOffset = 0;
        elapsed = 0;
        distance = 0;
        pointsAwardedThisRun = 0;
        spawnClock = 0;
        lastFrame = performance.now();
        overlay.hidden = true;
        startButton.textContent = 'Restart run';
        message.textContent = 'Stay sharp. Traffic gets faster the farther you go.';
        updateHud();
        canvas.focus();
        if (!animationFrame) animationFrame = window.requestAnimationFrame(frame);
    }

    function crash() {
        state = 'crashed';
        if (animationFrame) {
            window.cancelAnimationFrame(animationFrame);
            animationFrame = 0;
        }
        const finalDistance = Math.floor(distance);
        if (finalDistance > bestScore) {
            bestScore = finalDistance;
            localStorage.setItem(bestKey, String(bestScore));
        }
        updateHud();
        message.textContent = `Crash! You made it ${finalDistance.toLocaleString()} m. New run starting...`;
        overlayTitle.textContent = 'Wipeout!';
        overlayHint.textContent = `${finalDistance.toLocaleString()} m — get ready for another run.`;
        overlayButton.textContent = 'Play again';
        overlay.hidden = false;
        restartTimer = window.setTimeout(startGame, 1100);
        draw();
    }

    function frame(timestamp) {
        animationFrame = 0;
        const delta = Math.min((timestamp - lastFrame) / 1000, .05);
        lastFrame = timestamp;
        update(delta);
        draw();
        if (state === 'running') animationFrame = window.requestAnimationFrame(frame);
    }

    function startFromButton() {
        overlayTitle.textContent = 'Ready to go?';
        overlayHint.textContent = 'Dodge traffic and see how far you can go.';
        overlayButton.textContent = 'Start driving';
        startGame();
    }

    function chooseVehicle(vehicleId) {
        const vehicle = vehicles.find(candidate => candidate.id === vehicleId);
        if (!vehicle) return;
        if (!unlockedVehicles.has(vehicleId)) {
            if (points < vehicle.price) {
                garageMessage.textContent = `You need ${vehicle.price - points} more points to unlock the ${vehicle.name}.`;
                return;
            }
            points -= vehicle.price;
            unlockedVehicles.add(vehicleId);
            localStorage.setItem(pointsKey, String(points));
            saveUnlockedVehicles();
            garageMessage.textContent = `${vehicle.name} unlocked!`;
        } else {
            garageMessage.textContent = `${vehicle.name} selected.`;
        }
        selectedVehicleId = vehicleId;
        localStorage.setItem(selectedVehicleKey, selectedVehicleId);
        updateGarage();
        draw();
    }

    function choosePaint(paintId) {
        const paint = paints.find(candidate => candidate.id === paintId);
        if (!paint) return;
        if (!unlockedPaints.has(paintId)) {
            if (points < paint.price) {
                garageMessage.textContent = `You need ${paint.price - points} more points to unlock ${paint.name} paint.`;
                return;
            }
            points -= paint.price;
            unlockedPaints.add(paintId);
            localStorage.setItem(pointsKey, String(points));
            saveUnlockedPaints();
            garageMessage.textContent = `${paint.name} paint unlocked!`;
        } else {
            garageMessage.textContent = `${paint.name} paint selected.`;
        }
        selectedPaintId = paintId;
        localStorage.setItem(selectedPaintKey, selectedPaintId);
        updateGarage();
        draw();
    }

    startButton.addEventListener('click', startFromButton);
    overlayButton.addEventListener('click', startFromButton);
    vehicles.forEach(vehicle => {
        vehicle.button.addEventListener('click', () => chooseVehicle(vehicle.id));
    });
    paints.forEach(paint => {
        paint.button.addEventListener('click', () => choosePaint(paint.id));
    });
    document.querySelectorAll('.rush-steer').forEach(button => {
        button.addEventListener('click', () => changeLane(Number(button.dataset.steer)));
    });

    canvas.addEventListener('keydown', event => {
        const controls = {
            ArrowLeft: -1, a: -1, A: -1,
            ArrowRight: 1, d: 1, D: 1
        };
        if (Object.hasOwn(controls, event.key)) {
            event.preventDefault();
            changeLane(controls[event.key]);
        } else if (event.key === ' ' && state !== 'running') {
            event.preventDefault();
            startFromButton();
        }
    });

    canvas.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse') return;
        swipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointerup', event => {
        if (!swipeStart || swipeStart.id !== event.pointerId) return;
        const deltaX = event.clientX - swipeStart.x;
        const deltaY = event.clientY - swipeStart.y;
        swipeStart = null;
        if (Math.abs(deltaX) > 24 && Math.abs(deltaX) > Math.abs(deltaY)) {
            changeLane(deltaX < 0 ? -1 : 1);
        }
    });
    canvas.addEventListener('pointercancel', () => { swipeStart = null; });

    window.addEventListener('resize', resizeCanvas);
    bestDisplay.textContent = bestScore.toLocaleString();
    updateGarage();
    resizeCanvas();
    draw();
})();
