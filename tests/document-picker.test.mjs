import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
function load(name, dependencies) {
    const exports = {};
    const compiled = ts.transpileModule(read(name), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    runInNewContext(compiled, { exports, Error, console, require: (id) => dependencies[id] || {} });
    return exports;
}

test("title search uses document-only kernel pages, keeps namesakes and reports kernel failures", async () => {
    const pages = [];
    let fail = false;
    const api = load("src/components/tools/siyuanComponentDataApi.ts", {
        "@/api": { fullTextSearchBlock: async (q, options) => {
            assert.equal(q, "same");
            assert.equal(options.types.document, true);
            assert.equal(options.method, 0);
            pages.push(options.page);
            if (fail) return null;
            const id = String(options.page);
            const hit = { id, type: "d", box: "book" + id, content: "same", hPath: "/same" };
            return { blocks: [hit, hit, { id: "other", type: "p", content: "same" }], pageCount: 2 };
        } },
        "@/i18n/pluginI18n": { getHostI18n: () => ({ t: () => "search failed" }) },
    });
    const docs = await api.searchDocsByKeywordApi("DocTitle", " same ");
    assert.deepEqual(pages, [1, 2]);
    assert.deepEqual(Array.from(docs, (doc) => [doc.id, doc.content, doc.box]), [["1","same","book1"], ["2","same","book2"]]);
    fail = true;
    await assert.rejects(api.searchDocsByKeywordApi("DocTitle", "same"), /search failed/);
});

test("the desktop favorites menu opens exactly one guarded manager and returns focus", async () => {
    const dialogs = [];
    const notices = [];
    const captured = [];
    let granted = false;
    let entitlementChecks = 0;
    let focused = 0;
    const element = {
        isConnected: true,
        tabIndex: -1,
        hasAttribute: () => false,
        focus: (options) => {
            assert.equal(options.preventScroll, true);
            focused++;
        },
    };
    const mod = load("src/features/favorites-manager/open-favorites-manager.ts", {
        "@/i18n/pluginI18n": { getHostI18n: () => ({ t: (key) => key }) },
        "svelte": { mount: (_component, options) => { captured.push(options.props); } },
        "siyuan": { showMessage: (message) => notices.push(message) },
        "@/libs/dialog": { isSiyuanMobileFrontend: () => false, svelteDialog: (options) => {
            dialogs.push(options);
            options.constructor({});
            return { dialog: { element: { classList: { add() {} } } }, close() {} };
        } },
        "@/features/entitlement/homepage-entitlement": {
            ensureHomepageEntitlementGranted: async () => { entitlementChecks++; return granted; },
            resolveHomepageEntitlementMessage: (text) => text,
        },
    });
    const { resolveWidgetContextMenuActions, resolveWidgetContextMenuActionLabel } = load(
        "src/components/utils/widgetBlock/widgetContextMenuActions.ts", {},
    );
    const context = { widgetType: "favorites", placement: "homepage", plugin: {}, element, hasPersistedConfig: false };
    const actions = resolveWidgetContextMenuActions(mod.favoritesContextMenuActions, context);
    assert.equal(actions.length, 1);
    assert.equal(actions[0].id, "favorites.manage");
    assert.equal(actions[0].icon, "iconVIP");
    assert.equal(resolveWidgetContextMenuActionLabel(actions[0], context), "widget.docs.manageFavorites");
    assert.equal(resolveWidgetContextMenuActions(mod.favoritesContextMenuActions, { ...context, placement: "mobile" }).length, 0);

    await actions[0].execute(context);
    assert.equal(entitlementChecks, 1);
    assert.equal(dialogs.length, 0);
    assert.equal(notices.length, 1);
    assert.equal(focused, 0);
    granted = true;
    await actions[0].execute(context);
    assert.equal(entitlementChecks, 2);
    assert.equal(dialogs.length, 1);
    assert.equal(captured[0].plugin, context.plugin);
    assert.equal(Object.hasOwn(captured[0], "searchOnly"), false);
    dialogs[0].callback();
    assert.equal(focused, 1);
    assert.equal(element.tabIndex, -1);
});

test("only the favorites card registers the manager menu and neither card header has a separate search action", () => {
    const registry = read("src/components/utils/widgetBlock/widgetDefinitionRegistry.ts");
    const card = read("src/components/utils/widgetBlock/widget/favorites/favorites.svelte");
    const manager = read("src/features/favorites-manager/components/FavoritesManagerDialog.svelte");
    assert.equal([...registry.matchAll(/contextMenuActions: favoritesContextMenuActions/g)].length, 1);
    assert.match(registry, /type: "favorites"[^}]*contextMenuActions: favoritesContextMenuActions/);
    assert.doesNotMatch(card, /favorite-search-button|searchAndFavorite|openFavoriteDocumentSearch/);
    assert.doesNotMatch(manager, /searchOnly|searchAndFavorite/);
    assert.match(manager, /class="fm-nav"/);
    assert.match(manager, /class="fm-search-input"/);
    assert.match(manager, /await updateFavoriteIndex\(doc\.id, true\)/);
    const componentSettings = read("src/components/utils/widgetBlock/widget/favorites/favoritesSet.svelte");
    const mobileSettings = read("src/homepage/mobileHomepage/MobileWidgetContentForm.svelte");
    const docMenu = read("src/index.ts");
    assert.match(componentSettings, /openFavoritesManagerDialog/);
    assert.match(mobileSettings, /favorites-manager/);
    assert.match(docMenu, /addFavoriteDocumentSubmenu/);
});

test("the shared empty favorites card shows the document tree instruction in both locales", () => {
    const card = read("src/components/utils/widgetBlock/widget/favorites/favorites.svelte");
    const emptySnippet = card.match(/\{#snippet favoritesEmpty\(\)\}([\s\S]*?)\{\/snippet\}/)?.[1];
    assert.ok(emptySnippet);
    assert.equal([...card.matchAll(/\{@render favoritesEmpty\(\)\}/g)].length, 2);
    const messageKey = emptySnippet.match(/message=\{favoritesDataStatus === "limited" \? favoritesStatusMessage : widgetMessage\("([^"]+)"\)\}/)?.[1];
    assert.equal(messageKey, "widget.docs.addFavoritesFromTheDocumentTreeSContext");
    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const en = JSON.parse(read("public/i18n/en_US.json"));
    assert.equal(zh[messageKey], "可从文档树的右键菜单添加收藏。");
    assert.equal(en[messageKey], "Add favorites from the document tree's context menu.");
});

test("membership purchase and redemption instructions distinguish the subscription from a donation in both locales", () => {
    const en = JSON.parse(read("public/i18n/en_US.json"));
    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const source = read("src/homepage/homepageSetting/sections/VipSection.svelte");
    assert.match(source, /href=\{AFDIAN_PRODUCT_URL\}/);
    assert.match(source, /t\("settings\.buyAMembershipOnAfdianCopyThe"\)/);
    assert.match(zh["settings.buyAMembershipOnAfdianCopyThe"], /会员订阅.*普通赞赏.*私信.*兑换码.*激活/);
    assert.match(en["settings.buyAMembershipOnAfdianCopyThe"], /membership.*donation.*redemption code.*messages/i);
});

test("favorite search exposes full document locations and visible IDs without depending on hover", () => {
    const source = read("src/features/favorites-manager/components/FavoritesManagerDialog.svelte");
    const results = source.slice(source.indexOf("{#if searchResults.length > 0}"), source.indexOf("{:else if searchError}"));
    assert.match(results, /class="fm-search-title"[^>]*>\{doc\.content/);
    assert.match(results, /\{#if duplicateLocations\.has\(location\)\}\s*<bdi class="fm-search-id">\{doc\.id\}/);
    assert.match(results, /<span class="fm-search-path">\{location\}<\/span>/);
    assert.match(source, /\.fm-search-document\s*\{[^}]*overflow-wrap: anywhere/s);
    assert.match(source, /@container[^}]+\{[^}]+\}\s*\.fm-search-row \{ grid-template-columns: minmax\(0, 1fr\);/s);
});

test("favorite search guards composition and provides a keyboard-accessible retry", () => {
    const source = read("src/features/favorites-manager/components/FavoritesManagerDialog.svelte");
    assert.match(source, /oncompositionstart=\{startSearchComposition\}/);
    assert.match(source, /oncompositionend=\{finishSearchComposition\}/);
    assert.match(source, /async function doSearch\(\) \{\s*if \(searchComposing\) return;/);
    assert.match(source, /role="alert">\{searchError\}<\/p>\s*<button type="button"[^>]*onclick=\{retrySearch\}/);
    assert.match(source, /function retrySearch\(\) \{\s*searchInput\?\.focus\(\);\s*void doSearch\(\);/);
});
