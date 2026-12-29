import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

class ErrorBoundary extends React.Component {
    constructor(p) { super(p); this.state = { err: null }; }
    static getDerivedStateFromError(err) { return { err }; }
    render() {
        if (!this.state.err) return this.props.children;
        return (
            <div style={{ padding: 32, color: '#fecaca', background: '#1c0a0a', height: '100vh', fontFamily: 'monospace', whiteSpace: 'pre-wrap', overflow: 'auto' }}>
                <h2 style={{ color: '#fff' }}>WispFlow bir hatayla karşılaştı</h2>
                {String(this.state.err.stack || this.state.err)}
            </div>
        );
    }
}

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
