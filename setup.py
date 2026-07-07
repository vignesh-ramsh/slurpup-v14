from setuptools import setup, find_packages

with open("requirements.txt") as f:
    install_requires = f.read().strip().split("\n")

setup(
    name="slurpup",
    version="1.0.0",
    description="Slurpup ERP",
    author="harsha",
    author_email="harsha@slurpup.com",
    packages=find_packages(),
    zip_safe=False,
    include_package_data=True,
    install_requires=install_requires,
)
