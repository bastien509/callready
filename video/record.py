"""Records real CallReady footage from the live site with Playwright (Chrome, 1920x1080, light theme).
This Chrome has no Gemini Nano, so Smart mode shows the Firebase AI Logic cloud fallback.
usage: py record.py  -> video/raw/*.webm plus video/raw/marks.json (seconds of each step)"""
import asyncio, json, pathlib, time
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).parent
RAW = HERE / "raw"
URL = "https://petiht.com/ensayo/"
ANSWERS = [
    "Hi! I'm from Santo Domingo. I studied English for two years and I worked at a hotel front desk, so I really like helping people solve problems.",
    "A guest was upset because his room was not ready. I listened, I said I'm sorry, and I offered him a free drink while housekeeping finished. He left a good review.",
    "Yes, I can work nights and weekends, and I have a quiet place at home for remote shifts.",
    "Thank you for calling, my name is María. I understand, and I'm sorry about the surprise on your bill. Let me check your account right now.",
    "I see your promotion ended last month, that's why the price went up. I can apply a new 20 dollar discount for 12 months. Would that help today?",
]

async def main():
    RAW.mkdir(exist_ok=True)
    marks = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel="chrome", headless=True)
        ctx = await b.new_context(viewport={"width": 1920, "height": 1080}, record_video_dir=str(RAW), record_video_size={"width": 1920, "height": 1080}, color_scheme="light", bypass_csp=True)
        await ctx.add_init_script("try{localStorage.setItem('callready_theme','light');localStorage.setItem('callready_prefs',JSON.stringify({role:'service',country:'Dominican Republic',lang:'en',policy:'smart',tts:false}))}catch(e){}; document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='*{user-select:none}';document.head.appendChild(s)})")
        pg = await ctx.new_page()
        t0 = time.time()
        mark = lambda k: marks.__setitem__(k, round(time.time() - t0, 2))
        await pg.goto(URL); await pg.wait_for_timeout(2500); mark("landing")
        await pg.mouse.wheel(0, 900); await pg.wait_for_timeout(1500)
        await pg.mouse.wheel(0, 1400); await pg.wait_for_timeout(2500); mark("landing_hybrid")
        await pg.goto(URL + "app.html"); await pg.wait_for_timeout(2500); mark("setup")
        await pg.click("text=Hotel and travel reservations"); await pg.wait_for_timeout(700)
        await pg.click("text=Bilingual customer service"); await pg.wait_for_timeout(700)
        await pg.click("#start"); mark("start")
        async def wait_ready():
            await pg.wait_for_function("!document.getElementById('send').disabled", timeout=90000)
            await pg.wait_for_timeout(1200)
        await wait_ready(); mark("q1")
        for i, a in enumerate(ANSWERS):
            await pg.click("#answer")
            await pg.keyboard.type(a, delay=12)
            await pg.wait_for_timeout(400)
            await pg.keyboard.press("Enter"); mark(f"a{i+1}")
            if i == 1:
                await pg.wait_for_timeout(1500)
                await pg.locator(".coach-btn").last.click(); mark("coach")
            await wait_ready()
            if i == 1:
                await pg.wait_for_selector(".coach b", timeout=60000); await pg.wait_for_timeout(1500)
        await pg.wait_for_timeout(1500); mark("call_end")
        await pg.click("#end"); await pg.wait_for_timeout(1500); mark("review_page")
        await pg.click("#deep-btn"); await pg.wait_for_timeout(3500); mark("consent")
        await pg.click("#consent button[value=cloud]"); mark("deep_start")
        await pg.wait_for_selector(".result, #review-out .form-msg", timeout=120000); await pg.wait_for_timeout(1500); mark("deep_done")
        print("REVIEW:", (await pg.inner_text("#review-out"))[:300])
        print("EVENTS:", (await pg.inner_text("#events"))[:300])
        await pg.mouse.move(700, 600)
        for _ in range(4):
            await pg.mouse.wheel(0, 450); await pg.wait_for_timeout(1300)
        mark("end")
        await ctx.close(); await b.close()
    (RAW / "marks.json").write_text(json.dumps(marks, indent=1))
    print(json.dumps(marks))

asyncio.run(main())
