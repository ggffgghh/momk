const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

app.use(express.static(__dirname));

const MAP_SIZE = 2000;
const FOOD_COUNT = 150;
const players = {};
let food = [];

// Генерация еды
function spawnFood() {
    while (food.length < FOOD_COUNT) {
        food.push({
            id: Math.random().toString(36).substr(2, 9),
            x: Math.random() * MAP_SIZE,
            y: Math.random() * MAP_SIZE,
            color: `hsl(${Math.random() * 360}, 80%, 60%)`
        });
    }
}
spawnFood();

io.on('connection', (socket) => {
    console.log('Игрок зашел:', socket.id);

    // Создаем нового игрока
    players[socket.id] = {
        id: socket.id,
        x: Math.random() * MAP_SIZE,
        y: Math.random() * MAP_SIZE,
        radius: 25,
        color: `hsl(${Math.random() * 360}, 70%, 50%)`,
        targetX: 0,
        targetY: 0,
        name: `Игрок_${socket.id.substr(0, 4)}`
    };

    // Получаем направление мыши от клиента
    socket.on('move', (data) => {
        if (players[socket.id]) {
            players[socket.id].targetX = data.x;
            players[socket.id].targetY = data.y;
        }
    });

    socket.on('disconnect', () => {
        delete players[socket.id];
    });
});

// Главный игровой цикл (60 FPS)
setInterval(() => {
    for (let id in players) {
        let p = players[id];
        
        // Плавное движение к курсору (чем больше масса, тем медленнее скорость)
        let speed = Math.max(1.5, 6 - (p.radius * 0.02));
        let angle = Math.atan2(p.targetY, p.targetX);
        p.x += Math.cos(angle) * speed;
        p.y += Math.sin(angle) * speed;

        // Границы карты
        p.x = Math.max(p.radius, Math.min(MAP_SIZE - p.radius, p.x));
        p.y = Math.max(p.radius, Math.min(MAP_SIZE - p.radius, p.y));

        // Поедание еды
        for (let i = food.length - 1; i >= 0; i--) {
            let f = food[i];
            let dist = Math.hypot(p.x - f.x, p.y - f.y);
            if (dist < p.radius) {
                p.radius += 0.5; // Рост
                food.splice(i, 1);
                spawnFood();
            }
        }

        // Поедание других игроков
        for (let otherId in players) {
            if (id === otherId) continue;
            let other = players[otherId];
            let dist = Math.hypot(p.x - other.x, p.y - other.y);

            // Если один игрок больше другого минимум на 15% и накрыл его центр
            if (p.radius > other.radius * 1.15 && dist < p.radius) {
                p.radius += other.radius * 0.5;
                // Респавн съеденного игрока
                other.x = Math.random() * MAP_SIZE;
                other.y = Math.random() * MAP_SIZE;
                other.radius = 25;
            }
        }
    }

    // Рассылаем актуальное состояние мира всем игрокам
    io.emit('state', { players, food, mapSize: MAP_SIZE });
}, 1000 / 60);

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
    console.log('Сервер запущен на порту ' + PORT);
});
