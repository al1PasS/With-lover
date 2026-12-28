import { LockSimple } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function PageTitle({
  title,
  copy,
  action,
}: {
  title: string;
  copy: string;
  action?: ReactNode;
}) {
  return (
    <div className="little-page-title">
      <div>
        <span>OUR LITTLE WORLD</span>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {action}
    </div>
  );
}

export function VisitorGate({
  title,
  onLogin,
}: {
  title: string;
  onLogin: () => void;
}) {
  return (
    <div className="visitor-gate">
      <div className="visitor-gate-mark">
        <LockSimple weight="duotone" />
      </div>
      <div>
        <h1>{title}</h1>
        <p>
          这一页先轻轻合上了。这里收藏着只属于我们的内容，登录后就能继续翻看。
        </p>
        <button className="primary" onClick={onLogin}>
          登录后再看
        </button>
        <Link to="/">先回首页看看</Link>
      </div>
    </div>
  );
}
