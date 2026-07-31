const topbar = document.querySelector(".topbar");
const menu = document.querySelector(".menu");
const mobile = document.querySelector(".mobile-menu");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

document.documentElement.classList.add("motion-ready");

const progress = document.createElement("div");
progress.className = "scroll-progress";
progress.setAttribute("aria-hidden", "true");
document.body.prepend(progress);

let scrollFrame;
const updateHeader = () => {
  topbar?.classList.toggle("solid", scrollY > 40);
  const scrollable = document.documentElement.scrollHeight - innerHeight;
  const ratio = scrollable > 0 ? Math.min(scrollY / scrollable, 1) : 0;
  progress.style.transform = `scaleX(${ratio})`;
};
updateHeader();
addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    updateHeader();
    scrollFrame = null;
  });
}, { passive: true });

requestAnimationFrame(() => document.body.classList.add("is-loaded"));

const revealElements = [...document.querySelectorAll(".reveal")];
const revealGroups = [
  ".program-steps",
  ".photo-grid",
  ".works-grid",
];

revealGroups.forEach((selector) => {
  document.querySelectorAll(`${selector} > .reveal`).forEach((element, index) => {
    element.style.setProperty("--reveal-delay", `${Math.min(index * 90, 270)}ms`);
  });
});

if (reduceMotion.matches || !("IntersectionObserver" in window)) {
  revealElements.forEach((element) => element.classList.add("is-visible"));
} else {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -9%", threshold: 0.08 });

  revealElements.forEach((element) => revealObserver.observe(element));
}

menu?.addEventListener("click", () => {
  const open = menu.getAttribute("aria-expanded") !== "true";
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  mobile?.classList.toggle("open", open);
  document.body.classList.toggle("menu-open", open);
});

mobile?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  menu?.setAttribute("aria-expanded", "false");
  menu?.setAttribute("aria-label", "메뉴 열기");
  mobile.classList.remove("open");
  document.body.classList.remove("menu-open");
}));

addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || menu?.getAttribute("aria-expanded") !== "true") return;
  menu.click();
  menu.focus();
});

addEventListener("resize", () => {
  if (innerWidth <= 900 || menu?.getAttribute("aria-expanded") !== "true") return;
  menu.setAttribute("aria-expanded", "false");
  menu.setAttribute("aria-label", "메뉴 열기");
  mobile?.classList.remove("open");
  document.body.classList.remove("menu-open");
}, { passive: true });

const form = document.querySelector(".join-form");
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const selectedCourses = form.querySelectorAll('input[name="참여 과정"]:checked');
  const note = form.querySelector(".form-note");
  if (!selectedCourses.length) {
    note.textContent = "참여 희망 과정을 하나 이상 선택해 주세요.";
    note.classList.add("error");
    form.querySelector('input[name="참여 과정"]')?.focus();
    return;
  }
  note.textContent = "신청서를 안전하게 전송하고 있습니다.";
  note.classList.remove("error");
  const button = form.querySelector("button");
  button.disabled = true;
  button.firstChild.textContent = "전송 중... ";
  form.setAttribute("aria-busy", "true");

  const payload = {};
  new FormData(form).forEach((value, key) => {
    payload[key] = payload[key] ? `${payload[key]}, ${value}` : value;
  });
  payload._replyto = payload.email;

  try {
    const response = await fetch(form.dataset.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || result.success === false || result.success === "false") {
      throw new Error(result.message || "전송에 실패했습니다.");
    }
    location.assign("./thanks.html");
  } catch (error) {
    note.textContent = "전송하지 못했습니다. 잠시 후 다시 시도하거나 담당자에게 직접 문의해 주세요.";
    note.classList.add("error");
    button.disabled = false;
    button.firstChild.textContent = "신청서 보내기 ";
    form.removeAttribute("aria-busy");
  }
});
