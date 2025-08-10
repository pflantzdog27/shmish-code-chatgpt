import React, { useState, useEffect } from 'react';
import { IUsageService, UsageMetrics, DailyUsage, UsageLimits, UsageGraph24h } from '../../services/usage/interfaces.js';
import { Button } from './Button.js';

interface UsagePanelProps {
  usageService: IUsageService;
  isOpen: boolean;
  onClose: () => void;
}

type TabName = 'overview' | 'limits' | 'analytics';

export const UsagePanel: React.FC<UsagePanelProps> = ({ usageService, isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<TabName>('overview');
  const [dailyUsage, setDailyUsage] = useState<DailyUsage | null>(null);
  const [usageLimits, setUsageLimits] = useState<UsageLimits | null>(null);
  const [graph24h, setGraph24h] = useState<UsageGraph24h | null>(null);
  const [currentUsage, setCurrentUsage] = useState<{
    minute: UsageMetrics | null;
    day: UsageMetrics | null;
  }>({ minute: null, day: null });
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadUsageData();
      const interval = setInterval(loadUsageData, 30000); // Refresh every 30s
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const loadUsageData = async () => {
    setIsLoading(true);
    try {
      const [daily, limits, graph, minuteUsage, dayUsage] = await Promise.all([
        usageService.getDailyUsage(),
        usageService.getLimits(),
        usageService.get24HourGraph(),
        usageService.getCurrentUsage('minute'),
        usageService.getCurrentUsage('day')
      ]);

      setDailyUsage(daily);
      setUsageLimits(limits);
      setGraph24h(graph);
      setCurrentUsage({ minute: minuteUsage, day: dayUsage });
    } catch (error) {
      console.error('Failed to load usage data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const data = await usageService.exportUsageData();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `usage-data-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export data:', error);
    } finally {
      setIsExporting(false);
    }
  };

  const handleLimitsUpdate = async (newLimits: UsageLimits) => {
    try {
      await usageService.setLimits(newLimits);
      setUsageLimits(newLimits);
    } catch (error) {
      console.error('Failed to update limits:', error);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl h-3/4 overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-2xl font-bold">Usage Analytics</h2>
          <Button onClick={onClose} variant="secondary" size="small">
            ✕
          </Button>
        </div>

        <div className="flex border-b">
          <button
            className={`px-6 py-3 font-medium ${activeTab === 'overview' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-600 hover:text-gray-800'}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </button>
          <button
            className={`px-6 py-3 font-medium ${activeTab === 'limits' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-600 hover:text-gray-800'}`}
            onClick={() => setActiveTab('limits')}
          >
            Limits & Safety
          </button>
          <button
            className={`px-6 py-3 font-medium ${activeTab === 'analytics' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-600 hover:text-gray-800'}`}
            onClick={() => setActiveTab('analytics')}
          >
            Analytics
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="text-gray-500">Loading usage data...</div>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewTab 
                  dailyUsage={dailyUsage} 
                  currentUsage={currentUsage}
                  graph24h={graph24h}
                  onExport={handleExport}
                  isExporting={isExporting}
                />
              )}
              {activeTab === 'limits' && usageLimits && (
                <LimitsTab 
                  limits={usageLimits}
                  currentUsage={currentUsage}
                  onUpdate={handleLimitsUpdate}
                />
              )}
              {activeTab === 'analytics' && (
                <AnalyticsTab 
                  dailyUsage={dailyUsage}
                  graph24h={graph24h}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const OverviewTab: React.FC<{
  dailyUsage: DailyUsage | null;
  currentUsage: { minute: UsageMetrics | null; day: UsageMetrics | null };
  graph24h: UsageGraph24h | null;
  onExport: () => void;
  isExporting: boolean;
}> = ({ dailyUsage, currentUsage, graph24h, onExport, isExporting }) => {
  const formatCurrency = (amount: number) => `$${amount.toFixed(4)}`;
  const formatNumber = (num: number) => num.toLocaleString();

  return (
    <div className="space-y-6">
      {/* Current Usage Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-blue-50 p-4 rounded-lg">
          <div className="text-sm text-gray-600 mb-1">Today's Requests</div>
          <div className="text-2xl font-bold text-blue-600">
            {formatNumber(dailyUsage?.total.requests || 0)}
          </div>
        </div>
        <div className="bg-green-50 p-4 rounded-lg">
          <div className="text-sm text-gray-600 mb-1">Today's Tokens</div>
          <div className="text-2xl font-bold text-green-600">
            {formatNumber(dailyUsage?.total.tokens.total || 0)}
          </div>
        </div>
        <div className="bg-purple-50 p-4 rounded-lg">
          <div className="text-sm text-gray-600 mb-1">Today's Cost</div>
          <div className="text-2xl font-bold text-purple-600">
            {formatCurrency(dailyUsage?.total.cost.estimated || 0)}
          </div>
        </div>
      </div>

      {/* 24 Hour Graph */}
      {graph24h && (
        <div className="bg-white border rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-4">Last 24 Hours</h3>
          <div className="h-48 flex items-end justify-between space-x-1">
            {graph24h.hours.map((hour, index) => (
              <div key={index} className="flex flex-col items-center flex-1">
                <div
                  className="bg-blue-500 w-full min-h-1 rounded-t"
                  style={{
                    height: `${Math.max(1, (hour.requests / Math.max(...graph24h.hours.map(h => h.requests))) * 160)}px`
                  }}
                  title={`${hour.hour}:00 - ${hour.requests} requests, ${formatCurrency(hour.cost)}`}
                />
                <div className="text-xs text-gray-500 mt-1">
                  {hour.hour}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Provider Breakdown */}
      {dailyUsage && Object.keys(dailyUsage.byProvider).length > 0 && (
        <div className="bg-white border rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-4">Usage by Provider</h3>
          <div className="space-y-3">
            {Object.entries(dailyUsage.byProvider).map(([provider, usage]) => (
              <div key={provider} className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="capitalize font-medium">{provider}</div>
                </div>
                <div className="flex space-x-4 text-sm text-gray-600">
                  <span>{formatNumber(usage.requests)} requests</span>
                  <span>{formatNumber(usage.tokens.total)} tokens</span>
                  <span>{formatCurrency(usage.cost.estimated)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Current Rate Limits */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-2">Current Minute</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Requests:</span>
              <span>{formatNumber(currentUsage.minute?.requests || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Tokens:</span>
              <span>{formatNumber(currentUsage.minute?.tokens.total || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cost:</span>
              <span>{formatCurrency(currentUsage.minute?.cost.estimated || 0)}</span>
            </div>
          </div>
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-2">Today Total</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Requests:</span>
              <span>{formatNumber(currentUsage.day?.requests || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Tokens:</span>
              <span>{formatNumber(currentUsage.day?.tokens.total || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cost:</span>
              <span>{formatCurrency(currentUsage.day?.cost.estimated || 0)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Export Button */}
      <div className="flex justify-end">
        <Button 
          onClick={onExport} 
          disabled={isExporting}
          variant="secondary"
        >
          {isExporting ? 'Exporting...' : 'Export Usage Data'}
        </Button>
      </div>
    </div>
  );
};

const LimitsTab: React.FC<{
  limits: UsageLimits;
  currentUsage: { minute: UsageMetrics | null; day: UsageMetrics | null };
  onUpdate: (limits: UsageLimits) => void;
}> = ({ limits, currentUsage, onUpdate }) => {
  const [editedLimits, setEditedLimits] = useState(limits);

  const handleSave = () => {
    onUpdate(editedLimits);
  };

  const getUsagePercentage = (current: number, limit: number) => {
    return limit > 0 ? Math.min((current / limit) * 100, 100) : 0;
  };

  return (
    <div className="space-y-6">
      <div className="bg-yellow-50 p-4 rounded-lg">
        <h3 className="font-semibold text-yellow-800 mb-2">Friendly Usage Limits</h3>
        <p className="text-sm text-yellow-700">
          Set soft limits to help manage your API usage and costs. When limits are reached, 
          you'll receive friendly warnings before requests are blocked.
        </p>
      </div>

      {/* Per-Minute Limits */}
      <div className="bg-white border rounded-lg p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Per-Minute Limits</h3>
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={editedLimits.perMinute.enabled}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perMinute: { ...editedLimits.perMinute, enabled: e.target.checked }
              })}
              className="mr-2"
            />
            Enable
          </label>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium">Requests per minute</label>
              <span className="text-sm text-gray-600">
                {currentUsage.minute?.requests || 0} / {editedLimits.perMinute.requests}
              </span>
            </div>
            <input
              type="number"
              value={editedLimits.perMinute.requests}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perMinute: { ...editedLimits.perMinute, requests: parseInt(e.target.value) || 0 }
              })}
              className="w-full p-2 border rounded"
              disabled={!editedLimits.perMinute.enabled}
            />
            {editedLimits.perMinute.enabled && (
              <div className="mt-2 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-500 h-2 rounded-full transition-all"
                  style={{ 
                    width: `${getUsagePercentage(currentUsage.minute?.requests || 0, editedLimits.perMinute.requests)}%` 
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium">Tokens per minute</label>
              <span className="text-sm text-gray-600">
                {currentUsage.minute?.tokens.total || 0} / {editedLimits.perMinute.tokens}
              </span>
            </div>
            <input
              type="number"
              value={editedLimits.perMinute.tokens}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perMinute: { ...editedLimits.perMinute, tokens: parseInt(e.target.value) || 0 }
              })}
              className="w-full p-2 border rounded"
              disabled={!editedLimits.perMinute.enabled}
            />
            {editedLimits.perMinute.enabled && (
              <div className="mt-2 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-green-500 h-2 rounded-full transition-all"
                  style={{ 
                    width: `${getUsagePercentage(currentUsage.minute?.tokens.total || 0, editedLimits.perMinute.tokens)}%` 
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium">Cost per minute ($)</label>
              <span className="text-sm text-gray-600">
                ${(currentUsage.minute?.cost.estimated || 0).toFixed(4)} / ${editedLimits.perMinute.cost}
              </span>
            </div>
            <input
              type="number"
              step="0.01"
              value={editedLimits.perMinute.cost}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perMinute: { ...editedLimits.perMinute, cost: parseFloat(e.target.value) || 0 }
              })}
              className="w-full p-2 border rounded"
              disabled={!editedLimits.perMinute.enabled}
            />
            {editedLimits.perMinute.enabled && (
              <div className="mt-2 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-purple-500 h-2 rounded-full transition-all"
                  style={{ 
                    width: `${getUsagePercentage(currentUsage.minute?.cost.estimated || 0, editedLimits.perMinute.cost)}%` 
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Daily Limits */}
      <div className="bg-white border rounded-lg p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Daily Limits</h3>
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={editedLimits.perDay.enabled}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perDay: { ...editedLimits.perDay, enabled: e.target.checked }
              })}
              className="mr-2"
            />
            Enable
          </label>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium">Requests per day</label>
              <span className="text-sm text-gray-600">
                {currentUsage.day?.requests || 0} / {editedLimits.perDay.requests}
              </span>
            </div>
            <input
              type="number"
              value={editedLimits.perDay.requests}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perDay: { ...editedLimits.perDay, requests: parseInt(e.target.value) || 0 }
              })}
              className="w-full p-2 border rounded"
              disabled={!editedLimits.perDay.enabled}
            />
            {editedLimits.perDay.enabled && (
              <div className="mt-2 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-500 h-2 rounded-full transition-all"
                  style={{ 
                    width: `${getUsagePercentage(currentUsage.day?.requests || 0, editedLimits.perDay.requests)}%` 
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium">Tokens per day</label>
              <span className="text-sm text-gray-600">
                {currentUsage.day?.tokens.total || 0} / {editedLimits.perDay.tokens}
              </span>
            </div>
            <input
              type="number"
              value={editedLimits.perDay.tokens}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perDay: { ...editedLimits.perDay, tokens: parseInt(e.target.value) || 0 }
              })}
              className="w-full p-2 border rounded"
              disabled={!editedLimits.perDay.enabled}
            />
            {editedLimits.perDay.enabled && (
              <div className="mt-2 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-green-500 h-2 rounded-full transition-all"
                  style={{ 
                    width: `${getUsagePercentage(currentUsage.day?.tokens.total || 0, editedLimits.perDay.tokens)}%` 
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium">Cost per day ($)</label>
              <span className="text-sm text-gray-600">
                ${(currentUsage.day?.cost.estimated || 0).toFixed(4)} / ${editedLimits.perDay.cost}
              </span>
            </div>
            <input
              type="number"
              step="0.01"
              value={editedLimits.perDay.cost}
              onChange={(e) => setEditedLimits({
                ...editedLimits,
                perDay: { ...editedLimits.perDay, cost: parseFloat(e.target.value) || 0 }
              })}
              className="w-full p-2 border rounded"
              disabled={!editedLimits.perDay.enabled}
            />
            {editedLimits.perDay.enabled && (
              <div className="mt-2 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-purple-500 h-2 rounded-full transition-all"
                  style={{ 
                    width: `${getUsagePercentage(currentUsage.day?.cost.estimated || 0, editedLimits.perDay.cost)}%` 
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave}>Save Limits</Button>
      </div>
    </div>
  );
};

const AnalyticsTab: React.FC<{
  dailyUsage: DailyUsage | null;
  graph24h: UsageGraph24h | null;
}> = ({ dailyUsage, graph24h }) => {
  return (
    <div className="space-y-6">
      <div className="bg-green-50 p-4 rounded-lg">
        <h3 className="font-semibold text-green-800 mb-2">Privacy First Analytics</h3>
        <p className="text-sm text-green-700">
          All analytics are stored locally on your device. No usage data is transmitted to remote servers by default.
          Your conversation content is never logged or included in analytics.
        </p>
      </div>

      {/* Model Usage Distribution */}
      {dailyUsage && Object.keys(dailyUsage.byModel).length > 0 && (
        <div className="bg-white border rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-4">Model Usage Distribution</h3>
          <div className="space-y-3">
            {Object.entries(dailyUsage.byModel)
              .sort(([,a], [,b]) => b.requests - a.requests)
              .map(([model, usage]) => (
                <div key={model} className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="font-medium">{model}</div>
                    <div className="text-sm text-gray-600">
                      {usage.requests} requests • {usage.tokens.total.toLocaleString()} tokens
                    </div>
                  </div>
                  <div className="text-lg font-semibold">
                    ${usage.cost.estimated.toFixed(4)}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Usage Patterns */}
      {graph24h && (
        <div className="bg-white border rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-4">Usage Patterns (Last 24h)</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {graph24h.hours.reduce((sum, h) => sum + h.requests, 0)}
              </div>
              <div className="text-sm text-gray-600">Total Requests</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {Math.max(...graph24h.hours.map(h => h.requests))}
              </div>
              <div className="text-sm text-gray-600">Peak Hour</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">
                ${graph24h.hours.reduce((sum, h) => sum + h.cost, 0).toFixed(4)}
              </div>
              <div className="text-sm text-gray-600">Total Cost</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">
                {graph24h.hours.filter(h => h.requests > 0).length}
              </div>
              <div className="text-sm text-gray-600">Active Hours</div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4">Session Information</h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Session Start:</span>
            <span>{new Date().toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Data Storage:</span>
            <span className="text-green-600">Local Only</span>
          </div>
          <div className="flex justify-between">
            <span>Remote Telemetry:</span>
            <span className="text-green-600">Disabled</span>
          </div>
        </div>
      </div>
    </div>
  );
};