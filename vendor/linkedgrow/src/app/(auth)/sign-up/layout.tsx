import { Metadata } from "next";
import { requestAppUrl } from "@/lib/app-url-server";
import { isCloud } from "@/lib/edition";

// The trial belongs to the hosted service. An instance you run yourself takes
// no payment, so its description says what creating an account actually does.
const description = isCloud()
  ? "Create your CIT account and start a 7-day Pro trial. Bring your own API key for unlimited AI post generation. Everything included."
  : "Create your account on this CIT instance. Bring your own API key and generate posts through the provider you already pay for.";

export async function generateMetadata(): Promise<Metadata> {
  const APP_URL = await requestAppUrl();
  return {
    title: "Sign Up",
    description,
    openGraph: {
      title: "Sign Up - Create Your CIT Account",
      description:
        "Create your free CIT account and start growing your LinkedIn presence with AI-powered content.",
      url: `${APP_URL}/sign-up`,
      siteName: "CIT",
      type: "website",
    },
    twitter: {
      card: "summary",
      title: "Sign Up - CIT",
      description:
        "Create your free CIT account and start growing your LinkedIn presence.",
    },
    robots: {
      index: false,
      follow: true,
    },
    alternates: {
      canonical: `${APP_URL}/sign-up`,
    },
  };
}

export default function SignUpLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
