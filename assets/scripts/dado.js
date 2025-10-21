// Variables para Three.js
let scene, camera, renderer;
let cubeDice, icoDice;
let currentDice;
let numbersGroup;
let currentDiceType = 'd6';

// Variables para Cannon.js
let world, diceBody, floorBody;

// Estado de la aplicación
let isDragging = false;
let isFalling = false;
let hasResult = false;
let mouseX = 0, mouseY = 0;
let dragConstraint = null;

// Audio
let audio_roll = new Audio('../../assets/sounds/diceroll.mp3');
let audio_drop = new Audio('../../assets/sounds/coindrop.mp3');

// Configuraciones para el d6
const d6FaceConfigs = {
    1: { rotation: { x: 0, y: 0, z: 0 }, normal: new THREE.Vector3(0, 0, 1) },
    6: { rotation: { x: Math.PI, y: 0, z: 0 }, normal: new THREE.Vector3(0, 0, -1) },
    2: { rotation: { x: Math.PI/2, y: 0, z: 0 }, normal: new THREE.Vector3(0, 1, 0) },
    5: { rotation: { x: -Math.PI/2, y: 0, z: 0 }, normal: new THREE.Vector3(0, -1, 0) },
    3: { rotation: { x: 0, y: -Math.PI/2, z: 0 }, normal: new THREE.Vector3(1, 0, 0) },
    4: { rotation: { x: 0, y: Math.PI/2, z: 0 }, normal: new THREE.Vector3(-1, 0, 0) }
};

// Para el d20
const d20FaceConfigs = [];
for (let i = 1; i <= 20; i++) {
    d20FaceConfigs.push({
        rotation: { x: 0, y: 0, z: 0 },
        position: null,
        normal: null
    });
}

function init() {
    // Configurar escena
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(400, 400);
    renderer.setClearColor(0x1a1a1a);
    renderer.shadowMap.enabled = true;
    document.getElementById('diceContainer').appendChild(renderer.domElement);

    createCubeDice();
    createIcosahedronDice();

    // Posicionar cámara
    camera.position.set(4, 6, 4);
    camera.lookAt(0, 0, 0);

    // Añadir luces
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 5);
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    // Crear suelo visual
    const floorGeometry = new THREE.PlaneGeometry(20, 20);
    const floorMaterial = new THREE.MeshPhongMaterial({
        color: 0x333333,
        side: THREE.DoubleSide
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = Math.PI / 2;
    floor.position.y = -2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Inicializar física ANTES de updateDiceVisibility
    initCannon();

    // Inicialmente mostramos el d6
    updateDiceVisibility();

    // Setup event listeners
    setupEventListeners();

    animate();
}

function initCannon() {
    // Crear mundo físico
    world = new CANNON.World();
    world.gravity.set(0, -20, 0);
    world.broadphase = new CANNON.NaiveBroadphase();
    world.solver.iterations = 10;

    // Crear cuerpo para el suelo
    const floorShape = new CANNON.Plane();
    floorBody = new CANNON.Body({
        mass: 0,
        material: new CANNON.Material('floorMaterial')
    });
    floorBody.addShape(floorShape);
    floorBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    floorBody.position.set(0, -2, 0);
    world.addBody(floorBody);

    // Crear cuerpo para el dado
    createDiceBody();
}

function createDiceBody() {
    // Remover cuerpo anterior si existe
    if (diceBody) {
        world.removeBody(diceBody);
    }

    let diceShape;
    if (currentDiceType === 'd6') {
        diceShape = new CANNON.Box(new CANNON.Vec3(1, 1, 1));
    } else {
        // Para el d20, usamos una esfera por simplicidad
        diceShape = new CANNON.Sphere(1.5);
    }

    diceBody = new CANNON.Body({
        mass: 1,
        material: new CANNON.Material('diceMaterial')
    });
    diceBody.addShape(diceShape);
    diceBody.position.set(0, 2, 0);
    diceBody.linearDamping = 0.3;
    diceBody.angularDamping = 0.3;

    world.addBody(diceBody);

    // Configurar contacto entre dado y suelo
    const contactMaterial = new CANNON.ContactMaterial(
        diceBody.material,
        floorBody.material,
        {
            friction: 0.4,
            restitution: 0.3
        }
    );
    world.addContactMaterial(contactMaterial);
}

function updateDiceVisibility() {
    if (currentDiceType === 'd6') {
        cubeDice.visible = true;
        icoDice.visible = false;
        if (numbersGroup) numbersGroup.visible = false;
        currentDice = cubeDice;
    } else {
        cubeDice.visible = false;
        icoDice.visible = true;
        if (numbersGroup) numbersGroup.visible = true;
        currentDice = icoDice;
    }

    // Recrear el cuerpo físico cuando cambia el tipo de dado
    createDiceBody();
    resetDice();
}

function createCubeDice() {
    const geometry = new THREE.BoxGeometry(2, 2, 2);
    const materials = [];

    const faceOrder = [3, 4, 2, 5, 1, 6];

    for (let i = 0; i < 6; i++) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const context = canvas.getContext('2d');

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, 128, 128);

        context.fillStyle = '#000000';
        drawDiceFace(context, faceOrder[i]);

        const texture = new THREE.CanvasTexture(canvas);
        materials.push(new THREE.MeshStandardMaterial({
            map: texture,
            roughness: 0.2,
            metalness: 0.1
        }));
    }

    cubeDice = new THREE.Mesh(geometry, materials);
    cubeDice.castShadow = true;
    scene.add(cubeDice);
}

function createIcosahedronDice() {
    const radius = 1.5;
    const geometry = new THREE.IcosahedronGeometry(radius);

    const material = new THREE.MeshStandardMaterial({
        color: 0x2196F3,
        roughness: 0.2,
        metalness: 0.3
    });

    icoDice = new THREE.Mesh(geometry, material);
    icoDice.castShadow = true;
    scene.add(icoDice);

    createNumbersOnFaces(icoDice, radius);
}

function createNumbersOnFaces(icosahedron, radius) {
    numbersGroup = new THREE.Group();
    scene.add(numbersGroup);

    const positions = icosahedron.geometry.attributes.position;
    const faces = [];

    for (let i = 0; i < positions.count; i += 3) {
        const face = [];
        for (let j = 0; j < 3; j++) {
            const vertex = new THREE.Vector3();
            vertex.fromBufferAttribute(positions, i + j);
            face.push(vertex);
        }
        faces.push(face);
    }

    const faceCenters = [];
    for (const face of faces) {
        const center = new THREE.Vector3();
        for (const vertex of face) {
            center.add(vertex);
        }
        center.divideScalar(3);
        center.normalize().multiplyScalar(radius);

        let isUnique = true;
        for (const existingCenter of faceCenters) {
            if (existingCenter.distanceTo(center) < 0.1) {
                isUnique = false;
                break;
            }
        }

        if (isUnique && faceCenters.length < 20) {
            faceCenters.push(center);
        }
    }

    while (faceCenters.length < 20) {
        const phi = Math.acos(-1 + 2 * Math.random());
        const theta = 2 * Math.PI * Math.random();

        const x = Math.sin(phi) * Math.cos(theta);
        const y = Math.sin(phi) * Math.sin(theta);
        const z = Math.cos(phi);

        const pos = new THREE.Vector3(x, y, z).multiplyScalar(radius);

        let isUnique = true;
        for (const existingPos of faceCenters) {
            if (existingPos.distanceTo(pos) < 0.1) {
                isUnique = false;
                break;
            }
        }

        if (isUnique) {
            faceCenters.push(pos);
        }
    }

    const decals = [];

    for (let i = 0; i < 20; i++) {
        const faceCenter = faceCenters[i];

        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext('2d');

        context.fillStyle = 'white';
        context.font = 'bold 40px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText((i + 1).toString(), 32, 32);

        const texture = new THREE.CanvasTexture(canvas);
        const decalMaterial = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4
        });

        const decalGeometry = new THREE.PlaneGeometry(0.5, 0.5);
        const decal = new THREE.Mesh(decalGeometry, decalMaterial);

        decal.position.copy(faceCenter);
        decal.lookAt(faceCenter.clone().multiplyScalar(2));
        decal.position.copy(
            faceCenter.clone().normalize().multiplyScalar(radius * 1.01)
        );

        decal.userData = { value: i + 1 };
        numbersGroup.add(decal);

        decals.push({
            decal: decal,
            value: i + 1,
            position: faceCenter.clone(),
            normal: faceCenter.clone().normalize()
        });
    }

    // Calcular configuraciones para cada número del d20
    for (let i = 0; i < 20; i++) {
        const result = i + 1;
        const decalData = decals.find(d => d.value === result);

        if (decalData) {
            const facing = new THREE.Vector3(0, 0, 1);
            const faceNormal = decalData.position.clone().normalize();

            const quaternion = new THREE.Quaternion().setFromUnitVectors(faceNormal, facing);
            const euler = new THREE.Euler().setFromQuaternion(quaternion);

            d20FaceConfigs[result - 1].rotation = {
                x: euler.x,
                y: euler.y,
                z: euler.z
            };
            d20FaceConfigs[result - 1].position = decalData.position.clone();
            d20FaceConfigs[result - 1].normal = decalData.normal.clone();
        }
    }

    numbersGroup.visible = (currentDiceType === 'd20');
}

function drawDiceFace(context, number) {
    const dotPositions = {
        1: [[64, 64]],
        2: [[32, 32], [96, 96]],
        3: [[32, 32], [64, 64], [96, 96]],
        4: [[32, 32], [32, 96], [96, 32], [96, 96]],
        5: [[32, 32], [32, 96], [64, 64], [96, 32], [96, 96]],
        6: [[32, 32], [32, 64], [32, 96], [96, 32], [96, 64], [96, 96]]
    };

    context.beginPath();
    dotPositions[number].forEach(pos => {
        context.moveTo(pos[0], pos[1]);
        context.arc(pos[0], pos[1], 10, 0, Math.PI * 2);
    });
    context.fill();
}

function setupEventListeners() {
    const container = renderer.domElement;

    // Mouse events
    container.addEventListener('mousedown', onMouseDown);
    container.addEventListener('mousemove', onMouseMove);
    container.addEventListener('mouseup', onMouseUp);
    container.addEventListener('mouseleave', onMouseUp);

    // Touch events
    container.addEventListener('touchstart', onTouchStart);
    container.addEventListener('touchmove', onTouchMove);
    container.addEventListener('touchend', onTouchEnd);

    // Evento para cambiar entre dados
    document.querySelectorAll('input[name="diceType"]').forEach(radio => {
        radio.addEventListener('change', function() {
            currentDiceType = this.value;
            updateDiceVisibility();
        });
    });

    // Botón de lanzar dado
    document.getElementById('rollButton').addEventListener('click', rollDice);
}

function onMouseDown(event) {
    event.preventDefault();
    const rect = renderer.domElement.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    isDragging = true;
    hasResult = false;
    document.getElementById('resultDisplay').textContent = '';
}

function onMouseMove(event) {
    if (!isDragging) return;

    const rect = renderer.domElement.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    // Mover el dado con el mouse
    const distance = 5;
    const targetX = mouseX * distance;
    const targetY = mouseY * distance;

    diceBody.position.x = targetX;
    diceBody.position.y = targetY + 2;
    diceBody.position.z = 0;

    // Resetear velocidades mientras arrastra
    diceBody.velocity.set(0, 0, 0);
    diceBody.angularVelocity.set(0, 0, 0);
}

function onMouseUp(event) {
    if (!isDragging) return;

    isDragging = false;
    isFalling = true;

    // Aplicar un pequeño impulso angular aleatorio al soltar
    const randomSpin = 5;
    diceBody.angularVelocity.set(
        (Math.random() - 0.5) * randomSpin,
        (Math.random() - 0.5) * randomSpin,
        (Math.random() - 0.5) * randomSpin
    );

    // Reproducir sonido de lanzamiento
    try {
        audio_roll.play().catch(e => console.log('Error al reproducir sonido:', e));
    } catch (e) {
        console.log('Error al reproducir sonido:', e);
    }

    // Esperar a que se detenga para determinar resultado
    setTimeout(checkResult, 500);
}

function onTouchStart(event) {
    event.preventDefault();
    if (event.touches.length > 0) {
        const rect = renderer.domElement.getBoundingClientRect();
        mouseX = ((event.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
        mouseY = -((event.touches[0].clientY - rect.top) / rect.height) * 2 + 1;

        isDragging = true;
        hasResult = false;
        document.getElementById('resultDisplay').textContent = '';
    }
}

function onTouchMove(event) {
    if (!isDragging || event.touches.length === 0) return;

    const rect = renderer.domElement.getBoundingClientRect();
    mouseX = ((event.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = -((event.touches[0].clientY - rect.top) / rect.height) * 2 + 1;

    const distance = 5;
    const targetX = mouseX * distance;
    const targetY = mouseY * distance;

    diceBody.position.x = targetX;
    diceBody.position.y = targetY + 2;
    diceBody.position.z = 0;

    diceBody.velocity.set(0, 0, 0);
    diceBody.angularVelocity.set(0, 0, 0);
}

function onTouchEnd(event) {
    onMouseUp(event);
}

function checkResult() {
    const velocityThreshold = 0.1;
    const angularThreshold = 0.1;

    if (
        Math.abs(diceBody.velocity.x) > velocityThreshold ||
        Math.abs(diceBody.velocity.y) > velocityThreshold ||
        Math.abs(diceBody.velocity.z) > velocityThreshold ||
        Math.abs(diceBody.angularVelocity.x) > angularThreshold ||
        Math.abs(diceBody.angularVelocity.y) > angularThreshold ||
        Math.abs(diceBody.angularVelocity.z) > angularThreshold
    ) {
        setTimeout(checkResult, 300);
        return;
    }

    if (diceBody.position.y < -0.5 && !hasResult) {
        isFalling = false;
        hasResult = true;

        // Determinar resultado
        const result = getDiceResult();

        // Reproducir sonido de caída
        try {
            audio_drop.play().catch(e => console.log('Error al reproducir sonido:', e));
        } catch (e) {
            console.log('Error al reproducir sonido:', e);
        }

        // Mostrar resultado
        document.getElementById('resultDisplay').textContent = `Resultado: ${result}`;
        M.toast({html: `¡Resultado: ${result}!`, classes: 'rounded'});
    } else if (!hasResult) {
        setTimeout(checkResult, 300);
    }
}

function getDiceResult() {
    if (currentDiceType === 'd6') {
        // Para d6, determinar qué cara está hacia arriba
        const upVector = new THREE.Vector3(0, 1, 0);
        let closestFace = 1;
        let maxDot = -Infinity;

        for (let face = 1; face <= 6; face++) {
            const faceNormal = d6FaceConfigs[face].normal.clone();
            const quaternion = new THREE.Quaternion();
            quaternion.copy(diceBody.quaternion);
            faceNormal.applyQuaternion(quaternion);

            const dot = faceNormal.dot(upVector);
            if (dot > maxDot) {
                maxDot = dot;
                closestFace = face;
            }
        }

        return closestFace;
    } else {
        // Para d20, determinar qué cara está hacia arriba
        const upVector = new THREE.Vector3(0, 1, 0);
        let closestFace = 1;
        let maxDot = -Infinity;

        for (let i = 0; i < 20; i++) {
            if (!d20FaceConfigs[i].normal) continue;

            const faceNormal = d20FaceConfigs[i].normal.clone();
            const quaternion = new THREE.Quaternion();
            quaternion.copy(diceBody.quaternion);
            faceNormal.applyQuaternion(quaternion);

            const dot = faceNormal.dot(upVector);
            if (dot > maxDot) {
                maxDot = dot;
                closestFace = i + 1;
            }
        }

        return closestFace;
    }
}

function resetDice() {
    diceBody.position.set(0, 2, 0);
    diceBody.velocity.set(0, 0, 0);
    diceBody.angularVelocity.set(0, 0, 0);
    diceBody.quaternion.set(0, 0, 0, 1);

    hasResult = false;
    isFalling = false;
    isDragging = false;
    document.getElementById('resultDisplay').textContent = '';
}

function rollDice() {
    // Resetear dado a posición inicial
    resetDice();

    // Simular un lanzamiento automático
    isFalling = true;

    // Aplicar impulso hacia arriba y rotación aleatoria
    const upForce = 15 + Math.random() * 5;
    diceBody.applyImpulse(
        new CANNON.Vec3(
            Math.random() * 2 - 1,
            upForce,
            Math.random() * 2 - 1
        ),
        new CANNON.Vec3(0, 0, 0)
    );

    const randomSpin = 10;
    diceBody.angularVelocity.set(
        (Math.random() - 0.5) * randomSpin,
        (Math.random() - 0.5) * randomSpin,
        (Math.random() - 0.5) * randomSpin
    );

    // Reproducir sonido de lanzamiento
    try {
        audio_roll.play().catch(e => console.log('Error al reproducir sonido:', e));
    } catch (e) {
        console.log('Error al reproducir sonido:', e);
    }

    // Esperar a que se detenga para determinar resultado
    setTimeout(checkResult, 500);
}

function animate() {
    requestAnimationFrame(animate);

    // Actualizar física
    world.step(1/60);

    // Actualizar posición visual desde la física
    currentDice.position.copy(diceBody.position);
    currentDice.quaternion.copy(diceBody.quaternion);

    // Sincronizar el grupo de números con el icosaedro (d20)
    if (numbersGroup && currentDiceType === 'd20') {
        numbersGroup.position.copy(icoDice.position);
        numbersGroup.quaternion.copy(icoDice.quaternion);
    }

    renderer.render(scene, camera);
}

// Inicializar
document.addEventListener('DOMContentLoaded', function() {
    init();

    // Inicializar Materialize
    M.AutoInit();
});
