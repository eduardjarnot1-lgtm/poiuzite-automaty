# Závěrečná místní revize – 8. 12. 2026

Změny jsou pouze lokální. Nebyl proveden push, vytvoření PR ani nasazení na Netlify.

## Opravy

- Přepnutí jazyka otevře stejnou jazykovou stránku nahoře a přesune klávesnicový fokus na nadpis. Filtry a rozepsané formuláře se nadále přenášejí.
- Popisné části názvů AHT a Fastcorp jsou přeloženy v katalogu, nadpisech detailu a průvodci; značky se nemění.
- Pracovní text o otevírací době nahrazen žádostí o domluvení návštěvy předem.
- Doplněny překlady patičky a právních informací po doplnění identifikačních údajů.
- Kontrola místních odkazů nyní správně rozlišuje cestu souboru a parametr pro verzování skriptu.
- Prodej firmám i spotřebitelům, kontaktní adresa v Brně a oprávnění ke všem dodaným fotografiím, videím a pozadím potvrzeny uživatelem v tomto chatu. Licence není domýšlena; jde o prohlášení uživatele.
- Fakturační adresa v Olomouci zůstává oddělená od kontaktní adresy. ARES pro IČO 12684074 potvrdil jméno, sídlo a aktivní registraci RŽP: https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/12684074 .
- Hosting Netlify potvrzen dřívějším ověřením živého webu; status DPH ponechán nevyplněný dle zadání uživatele.

## Ověření

- Build 100 stránek, kontrola odkazů, kotev, titulků, popisů, nadpisů a alt textů: prošly.
- Německé a slovenské slovníky: žádné chybějící překlady ani nesoulad placeholderů.
- SEO kontrola: canonical, hreflang, 84 adres v sitemapě a noindex náhledů prošly.
- Všech 41 jednotkových testů prošlo.
- Prohlížeč: filtrování na Rhea XS, detail produktu a předvyplnění produktu, postup průvodcem, povinná pole formuláře, chybový stav po odmítnutí POST místním serverem, zachování zprávy a opětovné povolení tlačítka.
- Telefon 375 × 812: bez horizontálního přetečení na úvodu, kontaktu, detailu Rhea XS a průvodci. Mobilní menu lze otevřít a zavřít klávesou Escape.
- Nejde o úplný certifikační audit WCAG, právní posudek ani důkaz doručení e-mailu.

## Co zbývá před označením webu za hotový

1. Dokončit a schválit právní texty. Zůstávají pracovní/noindex. Chybí zejména způsob uzavření smlouvy, dodání/instalace, reklamační postup a případná odlišná adresa, pravidla pro použité zboží a uchování poptávek / e-mailový poskytovatel. Neupravovat tyto skutečnosti odhadem.
2. Status DPH nebyl na přání uživatele doplněn. V současném katalogu nejsou číselné ceny; před jejich zveřejněním musí být vyřešeny konečné spotřebitelské ceny a případné slevy. DIČ samo o sobě nebylo použito jako důkaz plátcovství.
3. Po výslovném schválení nasazení provést jeden skutečný test poptávky na Netlify včetně doručení do cílového e-mailu. Místní statický server tuto službu neposkytuje.
4. Po nasazení znovu zkontrolovat Search Console a sitemapu. Tato místní revize nemění stav zpracování u Googlu.
