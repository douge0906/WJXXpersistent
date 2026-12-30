// 万劫问仙 · 入口（2.5D 半立体 3D 开放世界 + AI 实时生成）
import '@fontsource/fusion-pixel-12px-proportional-sc/400.css';
import './ui/styles.css';
import { createGameApp } from './app';

const root = document.getElementById('game') ?? document.body;
createGameApp(root);
