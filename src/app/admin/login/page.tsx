import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/Logo";

export const metadata = { title: "دخول الإدارة", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="grid min-h-screen place-items-center bg-sand p-4">
      <div className="card w-full max-w-sm space-y-6 p-8">
        <Logo />
        <div>
          <h1 className="font-display text-xl font-bold">لوحة الإدارة والمبيعات</h1>
          <p className="text-xs text-taupe">للموظفين المصرح لهم فقط</p>
        </div>
        <LoginForm next={next ?? ""} />
      </div>
    </div>
  );
}
