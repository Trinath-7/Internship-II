import matplotlib.pyplot as plt
import numpy as np

# Set design aesthetic style
plt.style.use('seaborn-v0_8-darkgrid' if 'seaborn-v0_8-darkgrid' in plt.style.available else 'default')
fig, ax = plt.subplots(figsize=(10, 6), facecolor='#0f172a') # Dark slate background
ax.set_facecolor('#1e293b') # Darker slate for plot area

# Simulated 24-hour traffic density data (vehicles per kilometer or percentage occupancy)
hours = np.arange(0, 24)
# Highway 101 Density: high peaks during morning (8 AM) and evening (6 PM) rush hours
hwy_density = 15 + 65 * (np.exp(-((hours - 8)/2.5)**2) + np.exp(-((hours - 18)/3.0)**2)) + np.random.normal(5, 2.5, 24)
hwy_density = np.clip(hwy_density, 5, 95) # Clip values between 5% and 95%

# Junction 4 Volume: moderate traffic with similar peaks but lower capacity
junction_density = 10 + 45 * (np.exp(-((hours - 8.5)/2.0)**2) + np.exp(-((hours - 17.5)/2.5)**2)) + np.random.normal(3, 1.8, 24)
junction_density = np.clip(junction_density, 3, 75)

# Plot curves with premium neon colors
ax.plot(hours, hwy_density, label='Highway 101 Density (%)', color='#06b6d4', linewidth=2.5, marker='o', markersize=5) # Neon Cyan
ax.plot(hours, junction_density, label='Junction 4 Volume (%)', color='#8b5cf6', linewidth=2.5, marker='s', markersize=5) # Neon Purple

# Highlight critical congestion threshold
ax.axhline(y=80, color='#ef4444', linestyle='--', linewidth=1.5, alpha=0.8, label='Critical Congestion (>80%)')

# Titles & Labels
ax.set_title('Real-Time Traffic Density & Volume Monitoring (24-Hour Cycle)', fontsize=15, fontweight='bold', color='#f8fafc', pad=15)
ax.set_xlabel('Hour of the Day (24h format)', fontsize=12, color='#94a3b8', labelpad=10)
ax.set_ylabel('Lane Occupancy / Density (%)', fontsize=12, color='#94a3b8', labelpad=10)

# Styling ticks, grid, and borders
ax.tick_params(colors='#94a3b8', labelsize=10)
plt.xticks(np.arange(0, 25, 2))
ax.grid(True, linestyle='--', alpha=0.3, color='#475569')

# Legend styling
legend = ax.legend(facecolor='#0f172a', edgecolor='#475569', labelcolor='#f8fafc', loc='upper left', framealpha=0.9)
for text in legend.get_texts():
    text.fontweight = 'semibold'

# Set bounds
ax.set_ylim(-5, 105)
ax.set_xlim(-0.5, 23.5)

# Save the plot image
plt.tight_layout()
output_path = 'traffic_density_plot.png'
plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none')
print(f"Graph successfully generated and saved to {output_path}")
