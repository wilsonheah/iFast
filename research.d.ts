import type { Connect } from 'vite';
type Story = {
    title: string;
    date: string;
    url: string;
    summary: string;
};
export declare function matches(ticker: string, name: string, title: string): boolean;
export declare function evidence(topic: string, article: Story): string;
export declare const research: Connect.NextHandleFunction;
export declare const factsheet: Connect.NextHandleFunction;
export {};
