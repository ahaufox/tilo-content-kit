/**
 * App — 单页文档式 Demo：导航 / Hero / 综合演示 / 开发接入 / 使用文档 / 范围与边界
 *
 * 综合演示不再是一组按入口拆开的 Demo，而是一篇由 SDK 自己流式渲染的能力导览：
 * 标题、表格、代码块、提示卡、引用和链接都在推流过程中出现，读者看到的内容
 * 本身就是对七个入口的介绍。原来的能力总览、按场景接入与七入口演示不再渲染。
 */
import DemoSection from './DemoSection';
import MermaidSection from './components/MermaidSection';
import StartSection from './components/StartSection';
import BoundsSection from './components/BoundsSection';
import DocsSection from './components/DocsSection';
import { Toc } from './components/Toc';
import { INSTALL_SNIPPETS } from './data/snippets';
import { RepoLinks } from './components/RepoLinks';

export function App() {
  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <a className="nav-brand" href="#top">
            <span className="nav-name">@tilo-ui/content-kit</span>
          </a>
          <nav className="nav-links">
            <a href="#demo">综合演示</a>
            <a href="#mermaid">Mermaid</a>
            <a href="#start">开发接入</a>
            <a href="#docs">文档</a>
            <a href="#scope">边界</a>
            <RepoLinks variant="nav" />
          </nav>
        </div>
      </header>

      <div className="site">
        <main>
          <section className="hero" id="top">
            <p className="kicker">@tilo-ui/content-kit</p>
            <h1>
              <span>这份文档，</span>
              <span>正在介绍自己。</span>
            </h1>
            <p className="lede">
              一篇由 @tilo-ui/content-kit 现场流式渲染的能力导览：标题、表格、代码块、
              提示卡、引用、链接和暗色主题，都随着 token 到达逐段出现。七个入口写在同一篇文档里，
              不再拆成一节节说明。
            </p>
            <div className="hero-actions">
              <a className="btn primary" href="#demo">
                看它自己写出来
              </a>
              <a className="btn ghost" href="#start">
                开发接入
              </a>
              <RepoLinks variant="buttons" />
            </div>
            <code className="hero-install">{INSTALL_SNIPPETS.pnpm}</code>
          </section>

          <DemoSection />
          <MermaidSection />
          <StartSection />
          <DocsSection />
          <BoundsSection />
        </main>
      </div>

      <Toc />
    </>
  );
}

export default App;
