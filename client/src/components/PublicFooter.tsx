import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

type FooterLink = {
  label: string;
  route?: string;
  target?: string;
};

export default function PublicFooter() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const footerGroups: Array<{ title: string; links: FooterLink[] }> = [
    {
      title: t("home.footerPlatform"),
      links: [
        { label: t("home.footerLinks.workflow"), target: "workflow" },
        { label: t("home.footerLinks.candidates"), target: "for-candidates" },
        { label: t("home.footerLinks.plansLink"), target: "pricing" },
      ],
    },
    {
      title: t("home.footerWorkspace"),
      links: [
        { label: t("home.footerLinks.signIn"), route: "/login" },
        { label: t("home.footerLinks.createAccount"), route: "/signup" },
        { label: t("home.footerLinks.companyRequest"), route: "/company-request" },
      ],
    },
  ];

  const goToFooterLink = (link: FooterLink) => {
    if (link.route) {
      navigate(link.route);
      return;
    }

    if (!link.target) return;

    const section = document.getElementById(link.target);
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    navigate("/", { state: { scrollTo: link.target } });
  };

  return (
    <footer className="mts-footer">
      <div className="mts-footer-brand">
        <div className="mts-brand mts-brand--lg">
          <span className="mts-brand-mark mts-brand-mark--lg">
            <img src="/brand-logo.png" alt="" aria-hidden="true" />
          </span>
          <span className="mts-brand-name">Talent Scout</span>
        </div>
        <p>{t("home.footerTagline")}</p>
      </div>

      {footerGroups.map((group) => (
        <nav
          key={group.title}
          aria-label={`${group.title} footer links`}
          className="mts-footer-group"
        >
          <h2>{group.title}</h2>
          {group.links.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={() => goToFooterLink(link)}
            >
              {link.label}
            </button>
          ))}
        </nav>
      ))}

      <div className="mts-footer-bottom">
        <span>{t("home.footerBottom")}</span>
        <span>{t("home.footerBottomSub")}</span>
      </div>
    </footer>
  );
}
