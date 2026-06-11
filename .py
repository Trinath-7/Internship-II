n = int(input("Enter number of patients: "))
patients = []

for i in range(n):
    name = input("Enter patient name: ")
    severity = int(input("Enter severity (1-10): "))
    patients.append((name, severity))

patients.sort(key=lambda x: x[1], reverse=True)

print("\nPatient Priority List:")
for p in patients:
    print(p[0], "- Severity", p[1])

m = int(input("\nEnter number of regions: "))
regions = []
total_population = 0

for i in range(m):
    name = input("Enter region name: ")
    population = int(input("Enter population: "))
    regions.append((name, population))
    total_population += population

total_resources = float(input("Enter total resources: "))

print("\nResource Allocation:")
for r in regions:
    allocation = (r[1] / total_population) * total_resources
    print(r[0], "->", round(allocation, 2), "units")
