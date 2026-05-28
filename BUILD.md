# ClaudeCAD — Инструкция по сборке и запуску

## Требования

| Инструмент | Версия | Для чего |
|-----------|--------|---------|
| Visual Studio 2022 | 17.8+ | Сборка C# плагина |
| .NET 8 SDK | 8.0+ | Build |
| AutoCAD | 2023–2026 | Тестирование |
| Node.js | 20+ | React UI + License Server |
| pnpm / npm | любая | UI зависимости |

---

## Шаг 1 — Настройка AutoCAD API путей

Откройте `src/ClaudeCAD.Plugin/ClaudeCAD.Plugin.csproj`.

Измените путь к AutoCAD под вашу версию:
```xml
<ACAD_PATH>C:\Program Files\Autodesk\AutoCAD 2023</ACAD_PATH>
```

Или задайте переменную среды:
```
setx ACAD_PATH "C:\Program Files\Autodesk\AutoCAD 2024"
```

---

## Шаг 2 — Сборка React UI

```bash
cd src/ClaudeCAD.UI
npm install
npm run build
```

После сборки папка `dist/` автоматически копируется в плагин через `.csproj`.

---

## Шаг 3 — Сборка плагина

```bash
# Debug
dotnet build ClaudeCAD.sln -c Debug

# Release
dotnet build ClaudeCAD.sln -c Release
```

Выходные файлы: `src/ClaudeCAD.Plugin/bin/Release/net8.0-windows/`

---

## Шаг 4 — Установка плагина в AutoCAD

**Вариант A — NETLOAD (разработка):**
1. Откройте AutoCAD
2. В командной строке: `NETLOAD`
3. Выберите `ClaudeCAD.Plugin.dll` из папки output

**Вариант B — autoload через bundle (production):**
1. Создайте папку: `C:\ProgramData\Autodesk\ApplicationPlugins\ClaudeCAD.bundle\`
2. Скопируйте все файлы из output в эту папку
3. Создайте `PackageContents.xml` (пример ниже)
4. AutoCAD загрузит плагин автоматически при следующем запуске

`PackageContents.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<ApplicationPackage SchemaVersion="1.0" Version="0.2.1" ProductCode="{7C4A8E1B-2D3F-4E5A-9B6C-1D2E3F4A5B6C}"
  Name="ClaudeCAD" Description="AI Assistant for AutoCAD" Author="ClaudeCAD">
  <CompanyDetails Name="ClaudeCAD" />
  <RuntimeRequirements OS="Win64" Platform="AutoCAD" SeriesMin="R24.1" SeriesMax="*" />
  <Components>
    <RuntimeRequirements OS="Win64" Platform="AutoCAD" SeriesMin="R24.1" SeriesMax="*" />
    <ComponentEntry AppName="ClaudeCAD" Version="0.2.1" ModuleName="./ClaudeCAD.Plugin.dll"
      AppDescription="ClaudeCAD AI Plugin" />
  </Components>
</ApplicationPackage>
```

---

## Шаг 5 — Настройка License Server

```bash
cd tools/LicenseServer
npm install

# Первый запуск — сгенерирует RSA ключи и запишет keys.json
node server.js
```

После первого запуска:
1. Скопируйте `publicXml` из `keys.json`
2. Вставьте в `src/ClaudeCAD.Core/License/LicenseManager.cs` в константу `PublicKeyXml`
3. Пересоберите плагин

**Деплой на Railway (бесплатно):**
```bash
# railway.toml уже настроен
railway up
```

**Создание лицензионного ключа через API:**
```bash
curl -X POST https://your-server/api/keys \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: YOUR_ADMIN_SECRET" \
  -d '{"email":"client@example.com","plan":"pro","daysValid":365}'
```

---

## Шаг 6 — Использование

После загрузки в AutoCAD:

| Команда | Действие |
|---------|---------|
| `CLAUDECAD` или `CC` | Открыть панель |
| `CCTOGGLE` | Показать/скрыть панель |
| `CCCONTEXT` | Отправить контекст чертежа в AI |
| `CCUNDO` | Откатить последнее AI-действие |
| `Ctrl+K` (в панели) | Открыть командную палитру |

---

## Разработка UI (hot reload)

```bash
cd src/ClaudeCAD.UI
npm run dev
# Открыть http://localhost:5173
# Мок IPC работает автоматически — реальный AutoCAD не нужен
```

---

## Структура проекта

```
ClaudeCAD/
├── src/
│   ├── ClaudeCAD.Plugin/     C# AutoCAD плагин (.NET 8, WPF + WebView2)
│   ├── ClaudeCAD.Core/       Бизнес-логика (AI, License, SQLite)
│   └── ClaudeCAD.UI/         React + TypeScript + Tailwind UI
├── tools/
│   ├── LicenseServer/        Node.js сервер активации
│   └── LicenseGenerator/     CLI генератор ключей
└── BUILD.md                  Эта инструкция
```

---

## Переменные среды (License Server)

| Переменная | По умолчанию | Описание |
|-----------|-------------|---------|
| `PORT` | `3456` | Порт сервера |
| `ADMIN_SECRET` | `change-me-in-production` | Секрет для admin API |
| `DB_PATH` | `./licenses.db` | Путь к SQLite базе |

---

## Устранение проблем

**WebView2 не загружается:**
- Установите WebView2 Runtime: https://developer.microsoft.com/microsoft-edge/webview2/
- Убедитесь что `ui/index.html` присутствует рядом с DLL

**AutoCAD API not found:**
- Проверьте путь `ACAD_PATH` в csproj
- Убедитесь что AutoCAD 2023+ установлен

**License Server недоступен:**
- После первого деплоя скопируйте `publicXml` и пересоберите плагин
- Плагин работает offline 30 дней после последней проверки

**Dev mock не работает:**
- В dev режиме (Vite) IPC эмулируется через `MockIpc` в `bridge/ipc.ts`
- Реальные команды выполняются только через WebView2 в AutoCAD
