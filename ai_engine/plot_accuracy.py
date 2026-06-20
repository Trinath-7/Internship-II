import matplotlib.pyplot as plt
import numpy as np

# Set design aesthetic style
plt.style.use('seaborn-v0_8-darkgrid' if 'seaborn-v0_8-darkgrid' in plt.style.available else 'default')
fig, ax = plt.subplots(figsize=(10, 6), facecolor='#0f172a') # Dark slate background
ax.set_facecolor('#1e293b') # Darker slate for plot area

# Simulated training metrics over 50 epochs
epochs = np.arange(1, 51)
# Training accuracy converges quickly to ~98%
train_acc = 0.5 + 0.48 * (1 - np.exp(-epochs / 10)) + np.random.normal(0, 0.005, 50)
# Validation accuracy converges to ~92% and shows slight overfitting/fluctuations later
val_acc = 0.5 + 0.42 * (1 - np.exp(-epochs / 8)) + np.random.normal(0, 0.008, 50)

# Plot curves with premium neon colors
ax.plot(epochs, train_acc, label='Training Accuracy', color='#06b6d4', linewidth=2.5, marker='o', markersize=4) # Neon Cyan
ax.plot(epochs, val_acc, label='Validation Accuracy', color='#f97316', linewidth=2.5, marker='s', markersize=4) # Neon Orange

# Titles & Labels
ax.set_title('Training & Validation Accuracy curves over 50 Epochs', fontsize=16, fontweight='bold', color='#f8fafc', pad=15)
ax.set_xlabel('Epochs', fontsize=12, color='#94a3b8', labelpad=10)
ax.set_ylabel('Accuracy Score', fontsize=12, color='#94a3b8', labelpad=10)

# Styling ticks, grid, and borders
ax.tick_params(colors='#94a3b8', labelsize=10)
ax.grid(True, linestyle='--', alpha=0.3, color='#475569')

# Legend styling
legend = ax.legend(facecolor='#0f172a', edgecolor='#475569', labelcolor='#f8fafc', loc='lower right', framealpha=0.9)
for text in legend.get_texts():
    text.fontweight = 'semibold'

# Set bounds
ax.set_ylim(0.45, 1.02)
ax.set_xlim(0, 52)

# Save the plot image
plt.tight_layout()
output_path = 'accuracy_plot.png'
plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none')
print(f"Graph successfully generated and saved to {output_path}")
