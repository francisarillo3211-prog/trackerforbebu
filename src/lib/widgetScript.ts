export function generateScriptableWidgetCode(baseUrl: string, token: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `// Bloom Daily Tasks — Interactive iPhone Widget for Scriptable
// 1. Paste this entire script into the free Scriptable app on iPhone and name it "Bloom Tasks".
// 2. Add a Small, Medium, or Large Scriptable widget to your Home Screen.
// 3. Edit Widget -> Script: "Bloom Tasks" -> When Interacting: "Run Script".
//    Tapping the widget opens an instant checklist that syncs with Bloom and updates the widget right away!

const BASE_URL = ${JSON.stringify(cleanBase)};
const WIDGET_TOKEN = ${JSON.stringify(token)};

const THEMES = {
  rose: { accent: "#D48C98", softLight: "#FDF6F7", softDark: "#24191C", pillLight: "#F7E6E9", pillDark: "#3B262B" },
  lavender: { accent: "#9B8EC4", softLight: "#F7F6FC", softDark: "#1C1A26", pillLight: "#ECE8F7", pillDark: "#2D2840" },
  sage: { accent: "#7DA48E", softLight: "#F5F9F6", softDark: "#18211C", pillLight: "#E5F0E9", pillDark: "#25352C" },
  peach: { accent: "#E2957E", softLight: "#FDF7F4", softDark: "#241C19", pillLight: "#F8E8E2", pillDark: "#3B2A24" },
};

function localTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return \`\${y}-\${m}-\${d}\`;
}

function formatShortDate() {
  const df = new DateFormatter();
  df.dateFormat = "EEE, MMM d";
  return df.string(new Date());
}

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return "";
  const parts = hhmm.split(":").map(Number);
  const h = parts[0];
  const m = parts[1] || 0;
  if (Number.isNaN(h)) return "";
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return \`\${h12}:\${String(m).padStart(2, "0")} \${ampm}\`;
}

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "bloom_daily_tasks_cache.json");

async function loadData() {
  const url = \`\${BASE_URL}/api/widget/tasks?token=\${encodeURIComponent(WIDGET_TOKEN)}&date=\${localTodayISO()}\`;
  try {
    const req = new Request(url);
    req.timeoutInterval = 12;
    const json = await req.loadJSON();
    if (json && !json.error) {
      fm.writeString(cachePath, JSON.stringify(json));
      return { data: json, offline: false };
    }
    throw new Error(json?.error || "Failed to load");
  } catch (err) {
    if (fm.fileExists(cachePath)) {
      try {
        return { data: JSON.parse(fm.readString(cachePath)), offline: true };
      } catch (_) {}
    }
    return { data: null, error: String(err) };
  }
}

async function postTaskAction(payload) {
  const url = \`\${BASE_URL}/api/widget/tasks?token=\${encodeURIComponent(WIDGET_TOKEN)}\`;
  const req = new Request(url);
  req.method = "POST";
  req.headers = { "Content-Type": "application/json" };
  req.body = JSON.stringify({ ...payload, date: localTodayISO() });
  req.timeoutInterval = 12;
  return await req.loadJSON();
}

function drawProgressBar(pct, accentHex, trackHex, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const track = new Path();
  track.addRoundedRect(new Rect(0, 0, width, height), height / 2, height / 2);
  ctx.addPath(track);
  ctx.setFillColor(new Color(trackHex));
  ctx.fillPath();

  const clamped = Math.max(0, Math.min(100, pct));
  if (clamped > 0) {
    const fillW = Math.max(height, (width * clamped) / 100);
    const fill = new Path();
    fill.addRoundedRect(new Rect(0, 0, fillW, height), height / 2, height / 2);
    ctx.addPath(fill);
    ctx.setFillColor(new Color(accentHex));
    ctx.fillPath();
  }
  return ctx.getImage();
}

async function createWidget(preloaded) {
  const family = config.widgetFamily || "medium";
  const { data, offline, error } = preloaded || (await loadData());
  const w = new ListWidget();

  if (!data) {
    w.backgroundColor = Color.dynamic(new Color("#FDF6F7"), new Color("#1F1A1C"));
    w.setPadding(14, 16, 14, 16);
    const title = w.addText("Bloom Tasks");
    title.font = Font.boldSystemFont(14);
    title.textColor = new Color("#D48C98");
    w.addSpacer(6);
    const msg = w.addText(error || "Could not connect. Tap to retry.");
    msg.font = Font.systemFont(11);
    msg.textColor = Color.gray();
    return w;
  }

  const theme = THEMES[data.theme] || THEMES.rose;
  const accent = new Color(theme.accent);
  const bg = Color.dynamic(new Color(theme.softLight), new Color(theme.softDark));
  const fg = Color.dynamic(new Color("#2D2426"), new Color("#F7F2F3"));
  const muted = Color.dynamic(new Color("#7E6F73"), new Color("#A99BA0"));
  const pillBg = Color.dynamic(new Color(theme.pillLight), new Color(theme.pillDark));
  const pct = Number(data.dailyProgressPct || 0);
  const summary = data.summary || {};
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];

  // Lock Screen rectangular widget
  if (family === "accessoryRectangular") {
    const hdr = w.addText(\`Tasks · \${pct}% today\`);
    hdr.font = Font.boldSystemFont(12);
    w.addSpacer(2);
    const pending = tasks.filter((t) => !t.completed).slice(0, 2);
    if (pending.length === 0) {
      const done = w.addText("All caught up for today!");
      done.font = Font.systemFont(11);
    } else {
      for (const t of pending) {
        const line = w.addText(\`○ \${t.title}\`);
        line.font = Font.systemFont(11);
        line.lineLimit = 1;
      }
    }
    return w;
  }

  w.backgroundColor = bg;
  w.setPadding(14, 15, 12, 15);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  // Header row
  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const titleStack = header.addStack();
  titleStack.layoutVertically();
  const titleText = titleStack.addText("Daily Tasks");
  titleText.font = Font.boldSystemFont(family === "small" ? 13 : 15);
  titleText.textColor = fg;

  const dateText = titleStack.addText(offline ? \`\${formatShortDate()} · Offline\` : formatShortDate());
  dateText.font = Font.mediumSystemFont(10);
  dateText.textColor = muted;

  header.addSpacer();

  // Progress badge
  const badge = header.addStack();
  badge.backgroundColor = pillBg;
  badge.cornerRadius = 10;
  badge.setPadding(4, 8, 4, 8);
  const badgeText = badge.addText(\`\${pct}%\`);
  badgeText.font = Font.boldSystemFont(11);
  badgeText.textColor = accent;

  w.addSpacer(7);

  // Progress bar
  const barWidth = family === "small" ? 130 : 290;
  const barImg = drawProgressBar(
    pct,
    theme.accent,
    Device.isUsingDarkAppearance() ? theme.pillDark : theme.pillLight,
    barWidth,
    6
  );
  const barEl = w.addImage(barImg);
  barEl.imageSize = new Size(barWidth, 6);
  barEl.cornerRadius = 3;

  w.addSpacer(9);

  // Task list
  const maxItems = family === "small" ? 3 : family === "medium" ? 4 : 9;
  const shown = tasks.slice(0, maxItems);

  if (shown.length === 0) {
    w.addSpacer();
    const empty = w.addText("All caught up for today!");
    empty.font = Font.semiboldSystemFont(13);
    empty.textColor = accent;
    const sub = w.addText("Tap widget to add a new task.");
    sub.font = Font.systemFont(11);
    sub.textColor = muted;
    w.addSpacer();
  } else {
    for (let i = 0; i < shown.length; i++) {
      const t = shown[i];
      const row = w.addStack();
      row.layoutHorizontally();
      row.centerAlignContent();

      const prioColor =
        t.completed
          ? muted
          : t.priority === "high"
          ? new Color("#E06C75")
          : t.priority === "medium"
          ? accent
          : new Color("#7DA48E");

      const check = row.addText(t.completed ? "✓" : "○");
      check.font = Font.boldSystemFont(12);
      check.textColor = prioColor;

      row.addSpacer(6);

      const label = row.addText(t.title);
      label.font = t.completed ? Font.systemFont(12) : Font.mediumSystemFont(12);
      label.textColor = t.completed ? muted : fg;
      label.lineLimit = 1;

      if (family !== "small") {
        row.addSpacer();
        if (t.isOverdue) {
          const ov = row.addText("Late");
          ov.font = Font.boldSystemFont(10);
          ov.textColor = new Color("#E06C75");
        } else if (t.dueTime) {
          const tm = row.addText(formatTime12h(t.dueTime));
          tm.font = Font.systemFont(10);
          tm.textColor = muted;
        }
      }

      if (i < shown.length - 1) {
        w.addSpacer(family === "large" ? 6 : 4);
      }
    }
  }

  w.addSpacer();

  // Footer summary
  const footer = w.addStack();
  footer.layoutHorizontally();
  footer.centerAlignContent();

  const remaining = Number(summary.todayRemaining || 0);
  const extra = Math.max(0, tasks.length - shown.length);
  const leftSummary =
    remaining > 0
      ? \`\${remaining} left today\${extra > 0 ? \` · +\${extra} more\` : ""}\`
      : \`\${summary.completedTodayCount || 0} done today\`;

  const fLeft = footer.addText(leftSummary);
  fLeft.font = Font.mediumSystemFont(10);
  fLeft.textColor = muted;

  if (family !== "small" && (summary.habitsTotal > 0 || summary.routinesTotal > 0)) {
    footer.addSpacer();
    const parts = [];
    if (summary.habitsTotal > 0) parts.push(\`Habits \${summary.habitsDone}/\${summary.habitsTotal}\`);
    if (summary.routinesTotal > 0) parts.push(\`Routine \${summary.routinesDone}/\${summary.routinesTotal}\`);
    const fRight = footer.addText(parts.join(" · "));
    fRight.font = Font.mediumSystemFont(10);
    fRight.textColor = accent;
  }

  return w;
}

// Interactive tap-to-check-off view when tapping the widget ("Run Script" mode)
async function presentInteractiveChecklist() {
  const table = new UITable();
  table.showSeparators = true;
  let latestResult = await loadData();

  async function renderTable() {
    table.removeAllRows();
    const data = latestResult.data;

    const header = new UITableRow();
    header.isHeader = true;
    header.height = 56;
    const pct = data ? Number(data.dailyProgressPct || 0) : 0;
    const hCell = header.addText(
      \`Daily Tasks · \${pct}% today\`,
      \`\${formatShortDate()} · Tap any task to check it off\`
    );
    hCell.titleFont = Font.boldSystemFont(17);
    hCell.subtitleFont = Font.systemFont(12);
    table.addRow(header);

    // Quick-add row
    const addRow = new UITableRow();
    addRow.height = 48;
    addRow.dismissOnSelect = false;
    const addCell = addRow.addText("+ Add New Task", "Saves to Bloom & updates widget");
    addCell.titleColor = new Color("#D48C98");
    addCell.titleFont = Font.semiboldSystemFont(15);
    addRow.onSelect = async () => {
      const alert = new Alert();
      alert.title = "New Daily Task";
      alert.addTextField("Task title...");
      alert.addAction("Add for Today");
      alert.addAction("Add as Daily Recurring");
      alert.addCancelAction("Cancel");
      const idx = await alert.presentAlert();
      const title = (alert.textFieldValue(0) || "").trim();
      if (idx === -1 || !title) return;
      await postTaskAction({
        action: "add",
        title,
        recurring: idx === 1 ? "daily" : "none",
      });
      latestResult = await loadData();
      await renderTable();
    };
    table.addRow(addRow);

    const tasks = data && Array.isArray(data.tasks) ? data.tasks : [];
    if (tasks.length === 0) {
      const emptyRow = new UITableRow();
      emptyRow.height = 52;
      emptyRow.addText("All caught up for today!", "Tap '+ Add New Task' above to add one.");
      table.addRow(emptyRow);
    } else {
      for (const t of tasks) {
        const row = new UITableRow();
        row.height = 54;
        row.dismissOnSelect = false;
        const meta = [];
        if (t.isOverdue) meta.push("Overdue");
        if (t.dueTime) meta.push(formatTime12h(t.dueTime));
        if (t.recurring && t.recurring !== "none") meta.push(t.recurring);
        meta.push(t.priority);

        const cell = row.addText(
          \`\${t.completed ? "✓" : "○"}  \${t.title}\`,
          meta.join(" · ")
        );
        cell.titleFont = t.completed ? Font.systemFont(15) : Font.mediumSystemFont(15);
        cell.titleColor = t.completed ? Color.gray() : Color.dynamic(Color.black(), Color.white());
        cell.subtitleColor = t.isOverdue ? new Color("#E06C75") : Color.gray();

        row.onSelect = async () => {
          await postTaskAction({ action: "toggle", taskId: t.id });
          latestResult = await loadData();
          await renderTable();
        };
        table.addRow(row);
      }
    }

    // Open full Bloom web app row
    const openRow = new UITableRow();
    openRow.height = 46;
    const openCell = openRow.addText("Open Full Bloom App", "Opens Tasks in Safari");
    openCell.titleColor = Color.gray();
    openCell.titleFont = Font.systemFont(13);
    openRow.onSelect = () => {
      Safari.open(\`\${BASE_URL}/?tab=tasks\`);
    };
    table.addRow(openRow);

    table.reload();
  }

  await renderTable();
  await table.present(false);

  // Push fresh state to Home Screen widget immediately on close
  const refreshedWidget = await createWidget(latestResult);
  Script.setWidget(refreshedWidget);
}

if (config.runsInWidget) {
  const widget = await createWidget();
  Script.setWidget(widget);
} else {
  await presentInteractiveChecklist();
}
Script.complete();
`;
}
