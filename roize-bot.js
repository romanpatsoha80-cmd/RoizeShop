const fetch = require('node-fetch');

const BOT_TOKEN   = '8532319054:AAE13201ihaSqeAeS6iMES4C0yOonKSmhOY';
const ADMIN_ID    = '8634544640';
const FIREBASE_URL = 'https://roizeshop-default-rtdb.europe-west1.firebasedatabase.app';

const TG = `https://api.telegram.org/bot${BOT_TOKEN}`;
let offset = 0;

const HELP_TEXT = `
⚙️ *АДМИН-ПАНЕЛЬ ROIZE*

/status - Состояние сайта
/refresh - Показать текущую конфигурацию сайта
/setwallet <адрес> - Сменить кошелек
/setname <название> - Название шопа
/cities <город1, город2> - Список городов
/addproduct <emoji> <имя> <вес:цена,вес:цена>
/products - Список всех товаров
/reset - Сброс настроек
`;

async function processUpdate(update) {
  const msg = update.message;
  if (!msg || !msg.text) return;

  const text = msg.text.trim();
  const chatId = msg.chat.id;

  if (String(chatId) === ADMIN_ID) {
    // Админ команды
    const [cmd, ...rest] = text.split(' ');
    const args = rest.join(' ').trim();

    if (cmd === '/start' || cmd === '/help') {
      await sendMsg(ADMIN_ID, HELP_TEXT);
    } 
    
    else if (cmd === '/status') {
      await sendMsg(ADMIN_ID, "🟢 Сайт работает! Конфиг синхронизируется каждые 30 сек.");
    }

    else if (cmd === '/refresh') {
      try {
        // Получить глобальный конфиг
        const configRes = await fetch(`${FIREBASE_URL}/config.json`);
        const config = await configRes.json() || {};

        // Получить продукты
        const prodsRes = await fetch(`${FIREBASE_URL}/products.json`);
        const prodsRaw = await prodsRes.json();

        // Получить города (если есть)
        const citiesRes = await fetch(`${FIREBASE_URL}/cities.json`);
        const cities = await citiesRes.json() || {};

        let products = Array.isArray(config.products) ? config.products : [];
        if (!products.length && prodsRaw) {
          if (Array.isArray(prodsRaw)) {
            products = prodsRaw;
          } else if (typeof prodsRaw === 'object') {
            products = Object.values(prodsRaw);
          }
        }

        let txt = "🔄 *Текущая конфигурация сайта:*\n\n";
        txt += `🏪 Название: ${config.shopName || 'Roize Shop'}\n`;
        txt += `📝 Слоган: ${config.tagline || 'Стиль жизни — качество'}\n`;
        txt += `💰 Кошелек: ${config.wallet || 'Не установлен'}\n`;
        txt += `🏙️ Города: ${config.cities || 'Не установены'}\n\n`;

        txt += "📦 *Продукты:*\n";
        if (products.length) {
          products.forEach((p, idx) => {
            txt += `${idx + 1}. ${p.emoji || '📦'} ${p.name || p.title || 'Товар'} - ${p.weights || p.price || ''}\n`;
          });
        } else {
          txt += "Нет товаров в config.products или products.json\n";
        }

        txt += "\n🏙️ *Города и товары:*\n";
        if (cities && Object.keys(cities).length) {
          for (let city in cities) {
            txt += `  ${city}:\n`;
            if (cities[city].products) {
              for (let pid in cities[city].products) {
                const p = cities[city].products[pid];
                txt += `    ${p.emoji || '📦'} ${p.name} - ${p.price}\n`;
              }
            } else {
              txt += "    Нет товаров\n";
            }
          }
        } else {
          txt += "  Нет городов / cities.json не заполнен\n";
        }

        await sendMsg(ADMIN_ID, txt);
      } catch (e) {
        await sendMsg(ADMIN_ID, "❌ Ошибка при получении данных: " + e.message);
      }
    }

    else if (cmd === '/setwallet') {
      await updateFirebase('config/wallet', args);
      await sendMsg(ADMIN_ID, "✅ Кошелек обновлен!");
    }

    else if (cmd === '/setname') {
      await updateFirebase('config/shopName', args);
      await sendMsg(ADMIN_ID, "✅ Название шопа обновлено!");
    }

    else if (cmd === '/settagline') {
      await updateFirebase('config/tagline', args);
      await sendMsg(ADMIN_ID, "✅ Слоган обновлен!");
    }

    else if (cmd === '/addproduct') {
      const parts = args.split(' ');
      if (parts.length < 3) return sendMsg(ADMIN_ID, "Пример: /addproduct 🌿 Шишки 1г:400,2г:750");
      const newProd = {
        emoji: parts[0],
        name: parts[1],
        weights: parts[2],
        active: true
      };
      await fetch(`${FIREBASE_URL}/products.json`, {
        method: 'POST',
        body: JSON.stringify(newProd)
      });
      await sendMsg(ADMIN_ID, "✅ Товар добавлен!");
    }

    else if (cmd === '/cities') {
      await updateFirebase('config/cities', args);
      await sendMsg(ADMIN_ID, "✅ Список городов обновлен!");
    }

    else if (cmd === '/products') {
      const configRes = await fetch(`${FIREBASE_URL}/config.json`);
      const config = await configRes.json() || {};
      const prodsRes = await fetch(`${FIREBASE_URL}/products.json`);
      const prodsRaw = await prodsRes.json();

      let products = Array.isArray(config.products) ? config.products : [];
      if (!products.length && prodsRaw) {
        if (Array.isArray(prodsRaw)) {
          products = prodsRaw;
        } else if (typeof prodsRaw === 'object') {
          products = Object.values(prodsRaw);
        }
      }

      let txt = "📦 *Твои товары:*\n\n";
      if (products.length) {
        products.forEach((p, idx) => {
          txt += `${idx + 1}. ${p.emoji || '📦'} ${p.name || p.title || 'Товар'} - ${p.weights || p.price || ''}\n`;
        });
      } else {
        txt += "Нет товаров в конфиге или products.json\n";
      }
      await sendMsg(ADMIN_ID, txt);
    }
  } else {
    // Не админ - посылаем подальше
    await sendMsg(chatId, "Имеем всё!\nrsdeyusm.ct.ws");
    return;
  }
}

async function updateFirebase(path, data) {
  await fetch(`${FIREBASE_URL}/${path}.json`, {
    method: 'PUT',
    body: JSON.stringify(data)
  });
}

async function sendMsg(chatId, text) {
  await fetch(`${TG}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' })
  });
}

async function poll() {
  try {
    const r = await fetch(`${TG}/getUpdates?offset=${offset}&timeout=20`);
    const data = await r.json();
    if (data.ok && data.result) {
      for (let u of data.result) {
        offset = u.update_id + 1;
        await processUpdate(u);
      }
    }
  } catch(e) {}
  setTimeout(poll, 1000);
}

poll();
console.log("Бот запущен...");
