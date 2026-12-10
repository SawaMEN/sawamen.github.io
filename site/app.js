"use strict";

const byId = (id) => document.getElementById(id);
const catalog = JSON.parse(byId("catalog").textContent);
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "short", year: "numeric",
});
const shortDateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long",
});
const names = new Intl.Collator("ru");
const counts = new Intl.PluralRules("ru");
const projects = catalog.projects
  .map((project) => ({
    ...project,
    title: project.editorial.title || project.name,
    category: project.editorial.category || "",
    summary: project.editorial.summary || project.description,
    priority: project.editorial.priority ?? Number.MAX_SAFE_INTEGER,
    slug: (project.owner.toLowerCase() === "sawamen" ? project.name : project.owner + ":" + project.name).toLowerCase(),
  }))
  .sort((left, right) =>
    Number(left.fork) - Number(right.fork)
    || left.priority - right.priority
    || right.pushed.localeCompare(left.pushed)
    || names.compare(left.title, right.title));

const dialog = byId("project-dialog");
const search = byId("search");
const filters = [...document.querySelectorAll("[data-filter]")];
const categoryFilter = byId("category-filter");
const sortOrder = byId("sort-order");
const themeButton = byId("theme-toggle");
const mediaTheme = window.matchMedia("(prefers-color-scheme: dark)");
let savedTheme = "";
try { savedTheme = localStorage.getItem("sawamen-theme") || ""; } catch {}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = theme === "dark" ? "☼" : "☾";
  themeButton.setAttribute("aria-label", theme === "dark" ? "Светлая тема" : "Тёмная тема");
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#111a2c" : "#f4f6fa";
}
setTheme(savedTheme === "light" || savedTheme === "dark" ? savedTheme : mediaTheme.matches ? "dark" : "light");
themeButton.addEventListener("click", () => {
  savedTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("sawamen-theme", savedTheme); } catch {}
  setTheme(savedTheme);
});
mediaTheme.addEventListener?.("change", (event) => { if (!savedTheme) setTheme(event.matches ? "dark" : "light"); });
for (const category of [...new Set(projects.map(p => p.category).filter(Boolean))].sort(names.compare)) {
  const option = document.createElement("option");
  option.value = category;
  option.textContent = category;
  categoryFilter.append(option);
}
const stats = [[projects.length, "проектов"], [projects.filter(p => p.releases.length).length, "с релизами"], [new Set(projects.map(p => p.category).filter(Boolean)).size, "категорий"]];
for (const [value, label] of stats) {
  const item = node("div", "stat");
  item.append(node("strong", "", String(value)), node("span", "", label));
  byId("hero-stats").append(item);
}
let filter = "all";
let returnHash = "#projects";

function node(tag, className = "", text = "") {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
}

function link(text, href, className = "") {
  const item = node("a", className, text);
  item.href = href;
  return item;
}

function timestamp(date, formatter = dateFormat) {
  const item = node("time", "", formatter.format(new Date(date)));
  item.dateTime = date;
  return item;
}

function projectHash(project, release) {
  const hash = "#project/" + encodeURIComponent(project.slug);
  return release ? hash + "/" + encodeURIComponent(release.tag) : hash;
}

function categoryText(project) {
  return [
    project.owner,
    project.category,
    project.language,
    project.fork ? "Форк" : "",
    project.archived ? "Архив" : "",
  ].filter(Boolean).join(" · ") || "Репозиторий";
}

function chip(release) {
  const label = node("span", release.preview ? "chip chip-preview" : "chip", release.tag);
  if (release.preview) label.title = "Предрелиз";
  return label;
}

function projectIcon(project) {
  const kinds = {
    "Устройства": ["device", "M4 5h16v12H4z M9 21h6 M12 17v4 M8 9h8 M8 13h3"],
    "Android": ["android", "M7 3l2 3 M17 3l-2 3 M5 13a7 7 0 0 1 14 0v5H5z M9 11h.01 M15 11h.01 M9 18v3 M15 18v3"],
    "Сеть": ["network", "M12 3l8 5v8l-8 5-8-5V8z M4 8l8 5 8-5 M12 13v8"],
    "Боты": ["bot", "M4 8h16v12H4z M12 4v4 M8 12h.01 M16 12h.01 M8 16h8"],
    "Утилиты": ["tool", "M14 5a5 5 0 0 0-6 6L3 16l5 5 5-5a5 5 0 0 0 6-6l-4 4-5-5z"]
  };
  const [kind, path] = kinds[project.category] || ["code", "M9 6l-6 6 6 6 M15 6l6 6-6 6"];
  const wrapper = node("span", "project-icon icon-" + kind);
  wrapper.setAttribute("aria-hidden", "true");
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.65");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const shape = document.createElementNS(ns, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  wrapper.append(svg);
  return wrapper;
}

function card(project) {
  const item = node("article", "project-card");
  const top = node("div", "card-top");
  const icon = projectIcon(project);
  const type = node("span", "category", categoryText(project));
  const repository = link("↗", project.url);
  repository.setAttribute("aria-label", project.title + " на GitHub");
  repository.title = "Репозиторий на GitHub";
  top.append(icon, type, repository);
  const heading = node("h3");
  heading.append(link(project.title, projectHash(project)));
  const latest = project.releases.find((release) => !release.preview) || project.releases[0];
  const bottom = node("div", "card-bottom");
  if (latest) bottom.append(chip(latest));
  else bottom.append(node("span", "no-release", "Исходный код"));
  const actions = node("div", "card-actions");
  actions.append(link("Подробнее", projectHash(project), "history-link"));
  if (latest) {
    const download = link(latest.assets.length ? "Скачать ↓" : "Релиз →", projectHash(project, latest), "download-link");
    download.setAttribute("aria-label", (latest.assets.length ? "Скачать " : "Релиз ") + project.title);
    actions.append(download);
  } else actions.append(link("GitHub ↗", project.url, "download-link"));
  bottom.append(actions);
  item.append(top, heading, node("p", "", project.summary || "Исходный код и документация проекта на GitHub."), bottom);
  return item;
}

function normalize(text) {
  return text.toLowerCase().replaceAll("ё", "е").trim();
}

function renderProjects() {
  const words = normalize(search.value).split(/\s+/).filter(Boolean);
  const visible = projects.filter((project) => {
    if (filter === "sawamen" && project.owner.toLowerCase() !== "sawamen") return false;
    if (filter === "redgreenbox" && project.owner.toLowerCase() !== "redgreenbox") return false;
    if (filter === "releases" && !project.releases.length) return false;
    if (categoryFilter.value && categoryFilter.value !== project.category) return false;
    const text = normalize([project.name, project.title, categoryText(project), project.summary].join(" "));
    return words.every((word) => text.includes(word));
  });
  if (sortOrder.value === "updated") visible.sort((a,b) => b.pushed.localeCompare(a.pushed) || names.compare(a.title,b.title));
  if (sortOrder.value === "name") visible.sort((a,b) => names.compare(a.title,b.title));
  const noun = {one: "проект", few: "проекта", many: "проектов", other: "проекта"};
  byId("project-count").textContent = visible.length + " " + noun[counts.select(visible.length)] + " из " + projects.length;
  byId("project-grid").replaceChildren(...visible.map(card));
  byId("empty").hidden = visible.length > 0;
  for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
}

function renderUpdates() {
  const recent = projects
    .filter((project) => project.releases.length)
    .map((project) => ({ project, release: project.releases[0] }))
    .sort((left, right) => right.release.date.localeCompare(left.release.date));
  byId("updates").hidden = !recent.length;
  if (!recent.length) return;

  const { project, release } = recent[0];
  const featuredDate = byId("featured-date");
  featuredDate.dateTime = release.date;
  featuredDate.textContent = shortDateFormat.format(new Date(release.date));
  byId("featured-title").textContent = project.title;
  byId("featured-description").textContent = release.tag + " · " + project.summary;
  byId("featured-link").href = projectHash(project, release);
  byId("featured").hidden = false;

  byId("release-list").replaceChildren(...recent.slice(0, 6).map(({project, release}) => {
    const item = node("li");
    const row = link("", projectHash(project, release), "release-row");
    const arrow = node("span", "", "→");
    arrow.setAttribute("aria-hidden", "true");
    row.append(timestamp(release.date), node("strong", "", project.title), chip(release), arrow);
    item.append(row);
    return item;
  }));
}

function inlineNotes(value) {
  const fragment = document.createDocumentFragment();
  const markup = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|\x60([^\x60\n]+)\x60|(https?:\/\/[^\s<]+)/g;
  let end = 0;
  for (const match of value.matchAll(markup)) {
    fragment.append(value.slice(end, match.index));
    if (match[2] || match[5]) fragment.append(link(match[1] || match[5], match[2] || match[5]));
    else if (match[3]) fragment.append(node("strong", "", match[3]));
    else fragment.append(node("code", "", match[4]));
    end = match.index + match[0].length;
  }
  fragment.append(value.slice(end));
  return fragment;
}

function releaseNotes(text) {
  const notes = node("div", "release-notes");
  if (!text) {
    notes.append(node("p", "", "Описание версии отсутствует."));
    return notes;
  }

  let list = null;
  for (const [index, value] of text.split(/^ *\x60{3}[^\n]*$/m).entries()) {
    if (index % 2 !== 0) {
      const code = node("pre");
      code.append(node("code", "", value.trim()));
      notes.append(code);
      list = null;
      continue;
    }

    let table = null;
    for (const raw of value.replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
      const line = raw.trim();
      if (line.startsWith("|") && line.endsWith("|")) {
        const cells = line.slice(1, -1).split("|").map((cell) => cell.trim());
        if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
        const header = !table;
        if (header) {
          table = node("table");
          const wrapper = node("div", "release-table");
          wrapper.append(table);
          notes.append(wrapper);
        }
        const row = table.insertRow();
        for (const cell of cells) {
          const item = node(header ? "th" : "td");
          if (header) item.scope = "col";
          item.append(inlineNotes(cell));
          row.append(item);
        }
        list = null;
        continue;
      }

      table = null;
      const bullet = line.match(/^(?:([-*+])|(\d+)\.)\s+(.+)/);
      if (bullet) {
        const type = bullet[2] ? "ol" : "ul";
        if (list?.localName !== type) {
          list = node(type);
          if (bullet[2]) list.start = Number(bullet[2]);
          notes.append(list);
        }
        const item = node("li");
        item.append(inlineNotes(bullet[3]));
        list.append(item);
        continue;
      }

      list = null;
      if (!line || /^[-|: ]{3,}$/.test(line)) continue;
      const heading = line.match(/^#{1,6}\s+(.+)/);
      const item = node(heading ? "h4" : "p");
      item.append(inlineNotes(heading ? heading[1] : line));
      notes.append(item);
    }
  }
  return notes;
}

function fileSize(bytes) {
  const mib = bytes / 1048576;
  const formatter = new Intl.NumberFormat("ru-RU", {maximumFractionDigits: 1});
  return mib >= 1 ? formatter.format(mib) + " МБ" : formatter.format(bytes / 1024) + " КБ";
}

function versionSection(release, selected) {
  const details = node("details", "version");
  details.open = selected;
  const label = release.title.includes(release.tag) ? release.title : release.title + " · " + release.tag;
  const summary = node("summary", "", label);
  if (release.preview) summary.append(node("span", "chip chip-preview", "Предрелиз"));
  summary.append(timestamp(release.date));

  const body = node("div", "version-body");
  const actions = node("div", "version-actions");
  if (release.assets.length) {
    const assets = node("details", "asset-list");
    assets.open = selected;
    assets.append(node("summary", "", "Файлы релиза (" + release.assets.length + ")"));
    const list = node("ul");
    for (const asset of release.assets) {
      const item = node("li");
      item.append(link(asset.name, asset.url), node("span", "asset-size", fileSize(asset.bytes)));
      list.append(item);
    }
    assets.append(list);
    actions.append(assets);
  }
  actions.append(link("Полный релиз на GitHub ↗", release.url, "text-link"));
  body.append(actions, releaseNotes(release.notes));
  details.append(summary, body);
  return details;
}

function showProject(project, tag) {
  byId("project-title").textContent = project.title;
  byId("project-category").textContent = categoryText(project);
  byId("project-summary").textContent = project.summary;
  const links = [link("Код на GitHub ↗", project.url)];
  if (project.owner.toLowerCase() === "redgreenbox" && !project.releases.length) links.push(link("Релизы на GitHub ↗", project.url + "/releases"));
  if (project.releases.length) links.push(link("Все релизы ↗", project.url + "/releases"));
  if (project.changelog) links.push(link("Файл журнала ↗", project.changelog));
  links.push(link("Коммиты ↗", project.url + "/commits/" + encodeURIComponent(project.branch)));
  if (project.hasIssues) links.push(link("Задачи ↗", project.url + "/issues"));
  byId("project-links").replaceChildren(...links);

  const selected = project.releases.find((release) => release.tag === tag) || project.releases[0];
  const versions = byId("project-versions");
  if (selected) {
    versions.replaceChildren(...project.releases.map((release) => versionSection(release, release === selected)));
  } else {
    const message = project.changelog ? "Журнал проекта доступен в репозитории." : "История проекта доступна в коммитах на GitHub.";
    versions.replaceChildren(node("p", "", message));
  }

  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  if (tag && selected && selected !== project.releases[0]) {
    versions.querySelector(".version[open]")?.scrollIntoView({block: "nearest"});
  }
}

function syncLocation() {
  if (!location.hash.startsWith("#project/")) {
    returnHash = location.hash || "#projects";
    if (dialog.open) dialog.close();
    return;
  }

  try {
    const [slug, tag] = location.hash.slice("#project/".length).split("/").map(decodeURIComponent);
    const project = projects.find((item) => item.slug === slug.toLowerCase());
    if (project) {
      showProject(project, tag);
      return;
    }
  } catch (error) {
    if (!(error instanceof URIError)) throw error;
  }
  history.replaceState(null, "", returnHash);
  if (dialog.open) dialog.close();
}

search.addEventListener("input", renderProjects);
byId("quick-search").addEventListener("click", () => search.focus({preventScroll:true}));
document.addEventListener("keydown", event => {
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !dialog.open && !event.target.matches?.("input,textarea,select,[contenteditable=true]")) {
    event.preventDefault();
    byId("projects").scrollIntoView({block:"start"});
    search.focus({preventScroll:true});
  }
});
categoryFilter.addEventListener("change", renderProjects);
sortOrder.addEventListener("change", renderProjects);
for (const button of filters) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    renderProjects();
  });
}
byId("reset-search").addEventListener("click", () => {
  search.value = "";
  filter = "all";
  categoryFilter.value = "";
  sortOrder.value = "recommended";
  renderProjects();
  search.focus();
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  if (location.hash.startsWith("#project/")) history.replaceState(null, "", returnHash);
});
window.addEventListener("hashchange", syncLocation);

byId("catalog-date").append("Каталог от ", timestamp(catalog.updatedAt));
renderProjects();
renderUpdates();
syncLocation();
